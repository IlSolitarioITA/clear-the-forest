import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTreeAssets, LOG_SCALES, LOG_TINTS, SPECIES_PALETTES } from '../assets/treeGeometries';
import { HALF_WORLD, SPECIES_CONFIG, TreeSpecies } from '../config/constants';
import { audioEngine } from '../engine/audioEngine';
import { getTerrainGradient, getTerrainHeight } from '../engine/terrainMath';
import {
  MAX_FALLING_TREES,
  MAX_GROUND_LOGS,
  MAX_LEAF_PARTICLES,
  MAX_WOOD_CHIPS,
  spawnGroundLog,
  spawnLeafBurst,
  worldSim,
} from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _qYaw = new THREE.Quaternion();
const _qFall = new THREE.Quaternion();
const _qRoll = new THREE.Quaternion();
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisX = new THREE.Vector3(1, 0, 0);
const _color = new THREE.Color();
const _grad = { dhdx: 0, dhdz: 0, slope: 0 };
const CHIP_TINTS: Record<TreeSpecies, THREE.Color> = {
  [TreeSpecies.Pine]: new THREE.Color('#e2c191'),
  [TreeSpecies.Oak]: new THREE.Color('#d2a874'),
  [TreeSpecies.Redwood]: new THREE.Color('#c97a5b'),
};

function shortestAngleDiff(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function FallingAndLogs() {
  const assets = useMemo(() => getTreeAssets(), []);

  // Falling tree InstancedMeshes (one trunk + one canopy per species)
  const fallPineTrunkRef = useRef<THREE.InstancedMesh>(null);
  const fallPineCanopyRef = useRef<THREE.InstancedMesh>(null);
  const fallOakTrunkRef = useRef<THREE.InstancedMesh>(null);
  const fallOakCanopyRef = useRef<THREE.InstancedMesh>(null);
  const fallRedTrunkRef = useRef<THREE.InstancedMesh>(null);
  const fallRedCanopyRef = useRef<THREE.InstancedMesh>(null);

  const groundLogsRef = useRef<THREE.InstancedMesh>(null);
  const leavesRef = useRef<THREE.InstancedMesh>(null);
  const woodChipsRef = useRef<THREE.InstancedMesh>(null);

  const chipGeo = useMemo(() => new THREE.BoxGeometry(0.11, 0.032, 0.055), []);
  const chipMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
    []
  );

  // Initialize all pooled instances to scale 0
  useLayoutEffect(() => {
    const meshes = [
      fallPineTrunkRef.current,
      fallPineCanopyRef.current,
      fallOakTrunkRef.current,
      fallOakCanopyRef.current,
      fallRedTrunkRef.current,
      fallRedCanopyRef.current,
      groundLogsRef.current,
      leavesRef.current,
      woodChipsRef.current,
    ];
    for (const mesh of meshes) {
      if (!mesh) continue;
      for (let i = 0; i < mesh.count; i++) {
        mesh.setMatrixAt(i, _zeroMatrix);
        mesh.setColorAt(i, _color.setHex(0xffffff));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
    }
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // =========================================================================
    // 1. FALLING TREES PHYSICS (gravity, terrain impact, bounce, roll, log split)
    // =========================================================================
    const fallRefs: Record<
      TreeSpecies,
      { trunk: THREE.InstancedMesh | null; canopy: THREE.InstancedMesh | null }
    > = {
      [TreeSpecies.Pine]: { trunk: fallPineTrunkRef.current, canopy: fallPineCanopyRef.current },
      [TreeSpecies.Oak]: { trunk: fallOakTrunkRef.current, canopy: fallOakCanopyRef.current },
      [TreeSpecies.Redwood]: { trunk: fallRedTrunkRef.current, canopy: fallRedCanopyRef.current },
    };

    const speciesCursor: [number, number, number] = [0, 0, 0];

    for (let i = 0; i < MAX_FALLING_TREES; i++) {
      const slot = worldSim.fallingTrees[i];
      if (!slot.active) continue;

      const sp = slot.species;
      const cfg = SPECIES_CONFIG[sp];
      const treeLen = sp === TreeSpecies.Redwood ? 18.0 * slot.scale : 6.2 * slot.scale;
      const gravityAccel = sp === TreeSpecies.Redwood ? 3.2 : 5.4;

      // Compute local terrain slope in fall direction so tree collides accurately with ground
      const sampleDist = Math.min(treeLen * 0.65, 9.0);
      const landX = slot.x + slot.fallDirX * sampleDist;
      const landZ = slot.z + slot.fallDirZ * sampleDist;
      const landY = getTerrainHeight(landX, landZ);
      const slopeAngle = Math.atan2(slot.y - landY, sampleDist);
      const impactAngle = Math.PI * 0.5 + slopeAngle - 0.04;

      if (slot.bounces < 2) {
        slot.fallVel += Math.sin(Math.max(0.2, slot.fallAngle)) * gravityAccel * dt;
        slot.fallAngle += slot.fallVel * dt;

        if (slot.fallAngle >= impactAngle) {
          slot.fallAngle = impactAngle;
          if (slot.bounces === 0) {
            // First impact: leaf burst + realistic damped bounce
            const crownDist = sp === TreeSpecies.Redwood ? 14.5 * slot.scale : 5.0 * slot.scale;
            const cx = slot.x + slot.fallDirX * crownDist;
            const cz = slot.z + slot.fallDirZ * crownDist;
            const cy = getTerrainHeight(cx, cz) + 1.2;
            spawnLeafBurst(sp, cx, cy, cz, sp === TreeSpecies.Redwood ? 24 : 14, 3.0);
            audioEngine.playTreeFallThud(sp === TreeSpecies.Redwood);
          }
          slot.bounces += 1;
          slot.fallVel = -Math.abs(slot.fallVel) * (slot.bounces === 1 ? 0.34 : 0.14);
        }
      } else {
        slot.groundTimer += dt;
        // Subtle lateral roll on the forest floor
        slot.rollAngle += slot.rollVel * dt;
        slot.rollVel *= Math.max(0, 1 - dt * 3.8);

        if (!slot.logsSpawned && slot.groundTimer >= 0.25) {
          slot.logsSpawned = true;
          const logCount =
            cfg.minLogs + (cfg.maxLogs > cfg.minLogs ? Math.floor(Math.random() * (cfg.maxLogs - cfg.minLogs + 1)) : 0);
          const spacing = (sp === TreeSpecies.Redwood ? 3.1 : 1.75) * slot.scale;
          const perpX = -slot.fallDirZ;
          const perpZ = slot.fallDirX;
          useGameStore.getState().addWoodGenerated(logCount);

          for (let k = 0; k < logCount; k++) {
            const dist = 1.6 + k * spacing;
            const lx = slot.x + slot.fallDirX * dist + (Math.random() - 0.5) * 0.45;
            const lz = slot.z + slot.fallDirZ * dist + (Math.random() - 0.5) * 0.45;
            const ly = getTerrainHeight(lx, lz) + 0.55;
            const sideKick = (Math.random() - 0.5) * 2.6;
            spawnGroundLog(
              sp,
              lx,
              ly,
              lz,
              slot.fallDirX * 1.1 + perpX * sideKick,
              2.1 + Math.random() * 1.6,
              slot.fallDirZ * 1.1 + perpZ * sideKick,
              slot.fallYaw + Math.PI * 0.5 + (Math.random() - 0.5) * 0.35
            );
          }
        }

        if (slot.groundTimer >= 0.72) {
          slot.active = false;
          continue;
        }
      }

      // Compute transform matrix (pivot at stump top y + 0.5)
      const fadeProgress = slot.groundTimer > 0.25 ? (slot.groundTimer - 0.25) / 0.47 : 0;
      const curScale = slot.scale * Math.max(0.001, 1 - fadeProgress * fadeProgress);

      _qYaw.setFromAxisAngle(_axisY, slot.fallYaw);
      _qFall.setFromAxisAngle(_axisX, slot.fallAngle);
      _qRoll.setFromAxisAngle(_axisY, slot.rotY + slot.rollAngle);
      _quat.copy(_qYaw).multiply(_qFall).multiply(_qRoll);

      // Slight lateral roll shift once on ground
      const perpX = -slot.fallDirZ;
      const perpZ = slot.fallDirX;
      const rollShift = slot.rollAngle * 0.22;
      _pos.set(slot.x + perpX * rollShift, slot.y + 0.45, slot.z + perpZ * rollShift);
      _scale.setScalar(curScale);
      _mat.compose(_pos, _quat, _scale);

      const idxInSpecies = speciesCursor[sp]++;
      const refs = fallRefs[sp];
      const palette = SPECIES_PALETTES[sp];
      if (refs.trunk && refs.canopy && idxInSpecies < MAX_FALLING_TREES) {
        refs.trunk.setMatrixAt(idxInSpecies, _mat);
        refs.canopy.setMatrixAt(idxInSpecies, _mat);

        _color.copy(palette.barkDark).lerp(palette.barkLight, slot.colorTint);
        refs.trunk.setColorAt(idxInSpecies, _color);
        _color.copy(palette.canopyDark).lerp(palette.canopyLight, slot.colorTint);
        refs.canopy.setColorAt(idxInSpecies, _color);
      }
    }

    // Clear unused slots for each species
    for (const sp of [TreeSpecies.Pine, TreeSpecies.Oak, TreeSpecies.Redwood] as const) {
      const refs = fallRefs[sp];
      if (!refs.trunk || !refs.canopy) continue;
      for (let j = speciesCursor[sp]; j < MAX_FALLING_TREES; j++) {
        refs.trunk.setMatrixAt(j, _zeroMatrix);
        refs.canopy.setMatrixAt(j, _zeroMatrix);
      }
      refs.trunk.instanceMatrix.needsUpdate = true;
      refs.canopy.instanceMatrix.needsUpdate = true;
      if (refs.trunk.instanceColor) refs.trunk.instanceColor.needsUpdate = true;
      if (refs.canopy.instanceColor) refs.canopy.instanceColor.needsUpdate = true;
    }

    // =========================================================================
    // 2. GROUND PHYSICAL LOGS (gravity, bounce, downhill rolling, flat-ground stop, pickup)
    // =========================================================================
    const groundMesh = groundLogsRef.current;
    if (groundMesh) {
      const store = useGameStore.getState();
      const px = worldSim.playerPos.x;
      const pz = worldSim.playerPos.z;
      let canCarryMore = store.carriedLogs.length < store.shoulderCapacity;
      let visibleCount = 0;
      const bound = HALF_WORLD - 5.0;

      for (let i = 0; i < MAX_GROUND_LOGS; i++) {
        const log = worldSim.groundLogs[i];
        if (!log.active) continue;

        log.age += dt;
        const [sx, sy, sz] = LOG_SCALES[log.species];
        const logRadius = 0.21 * sy;

        log.vy -= 18.0 * dt;
        log.x += log.vx * dt;
        log.y += log.vy * dt;
        log.z += log.vz * dt;

        // Keep rolling logs inside the playable map
        if (log.x < -bound) {
          log.x = -bound;
          log.vx = Math.abs(log.vx) * 0.35;
        } else if (log.x > bound) {
          log.x = bound;
          log.vx = -Math.abs(log.vx) * 0.35;
        }
        if (log.z < -bound) {
          log.z = -bound;
          log.vz = Math.abs(log.vz) * 0.35;
        } else if (log.z > bound) {
          log.z = bound;
          log.vz = -Math.abs(log.vz) * 0.35;
        }

        const floorY = getTerrainHeight(log.x, log.z) + logRadius;
        const onGround = log.y <= floorY + 0.03;

        if (log.y <= floorY) {
          log.y = floorY;
          if (Math.abs(log.vy) > 1.2) {
            log.vy = -log.vy * 0.34;
          } else {
            log.vy = 0;
          }
        }

        if (onGround) {
          // Sample terrain slope gradient to drive realistic downhill rolling
          getTerrainGradient(log.x, log.z, _grad);

          if (_grad.slope > 0.042) {
            // Downhill slope acceleration along (-dhdx, -dhdz)
            const invSlope = 1 / _grad.slope;
            const downX = -_grad.dhdx * invSlope;
            const downZ = -_grad.dhdz * invSlope;
            const accel = 13.8 * _grad.slope;

            log.vx += downX * accel * dt;
            log.vz += downZ * accel * dt;

            // Gentle rolling resistance on slopes + terminal velocity cap
            const slopeDamp = Math.max(0, 1 - dt * 1.15);
            log.vx *= slopeDamp;
            log.vz *= slopeDamp;

            const spd = Math.hypot(log.vx, log.vz);
            if (spd > 9.5) {
              const clampScale = 9.5 / spd;
              log.vx *= clampScale;
              log.vz *= clampScale;
            }

            // Smoothly align log's geometric cylinder axis (local X) perpendicular to downhill velocity (+Z)
            if (spd > 0.25) {
              const rollYaw = Math.atan2(log.vx, log.vz);
              log.rotY += shortestAngleDiff(rollYaw, log.rotY) * Math.min(1, dt * 5.0);
            }
          } else {
            // Flat ground: coast briefly with momentum, then stop cleanly without endless sliding
            const flatDamp = Math.max(0, 1 - dt * 3.8);
            log.vx *= flatDamp;
            log.vz *= flatDamp;
            if (Math.hypot(log.vx, log.vz) < 0.08) {
              log.vx = 0;
              log.vz = 0;
            }
          }
        }

        const horizSpeed = Math.hypot(log.vx, log.vz);
        if (horizSpeed > 0.015) {
          // Physical cylinder rolling around its own X axis proportional to distance / radius
          log.rollAngle += (horizSpeed / logRadius) * dt;
        }

        // Auto-pickup when player walks near (works while rolling or stopped in the valley)
        if (canCarryMore && log.age > 0.35) {
          const dx = px - log.x;
          const dz = pz - log.z;
          const distSq = dx * dx + dz * dz;
          if (distSq < 2.35 * 2.35) {
            const added = useGameStore.getState().pushCarriedLog(log.species);
            if (added) {
              log.active = false;
              const nextState = useGameStore.getState();
              canCarryMore = nextState.carriedLogs.length < nextState.shoulderCapacity;
              continue;
            }
          }
        }

        // Pure quaternion composition: yaw aligns cylinder perpendicular to slope, then roll around local X axis
        _pos.set(log.x, log.y, log.z);
        _qYaw.setFromAxisAngle(_axisY, log.rotY);
        _qRoll.setFromAxisAngle(_axisX, log.rollAngle);
        _quat.copy(_qYaw).multiply(_qRoll);
        _scale.set(sx, sy, sz);
        _mat.compose(_pos, _quat, _scale);

        groundMesh.setMatrixAt(visibleCount, _mat);
        groundMesh.setColorAt(visibleCount, LOG_TINTS[log.species]);
        visibleCount++;
      }

      for (let j = visibleCount; j < MAX_GROUND_LOGS; j++) {
        groundMesh.setMatrixAt(j, _zeroMatrix);
      }
      groundMesh.instanceMatrix.needsUpdate = true;
      if (groundMesh.instanceColor) groundMesh.instanceColor.needsUpdate = true;
    }

    // =========================================================================
    // 3. LEAF BURST PARTICLES
    // =========================================================================
    const leafMesh = leavesRef.current;
    if (leafMesh) {
      let visibleLeaves = 0;
      for (let i = 0; i < MAX_LEAF_PARTICLES; i++) {
        const p = worldSim.leafParticles[i];
        if (!p.active) continue;

        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }

        p.vy -= 5.8 * dt;
        p.vx *= Math.max(0, 1 - dt * 1.8);
        p.vz *= Math.max(0, 1 - dt * 1.8);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rotX += dt * 4.5;
        p.rotY += dt * 3.8;
        p.rotZ += dt * 3.2;

        const fade = 1 - p.life / p.maxLife;
        _pos.set(p.x, p.y, p.z);
        _euler.set(p.rotX, p.rotY, p.rotZ);
        _quat.setFromEuler(_euler);
        _scale.setScalar(p.scale * fade);
        _mat.compose(_pos, _quat, _scale);

        leafMesh.setMatrixAt(visibleLeaves, _mat);
        leafMesh.setColorAt(visibleLeaves, SPECIES_PALETTES[p.species].canopyLight);
        visibleLeaves++;
      }

      for (let j = visibleLeaves; j < MAX_LEAF_PARTICLES; j++) {
        leafMesh.setMatrixAt(j, _zeroMatrix);
      }
      leafMesh.instanceMatrix.needsUpdate = true;
      if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
    }

    // =========================================================================
    // 4. BALLISTIC WOOD CHIPS & SAWDUST POOL (fly, land on terrain, fade & recycle)
    // =========================================================================
    const chipMesh = woodChipsRef.current;
    if (chipMesh) {
      let visibleChips = 0;
      for (let i = 0; i < MAX_WOOD_CHIPS; i++) {
        const c = worldSim.woodChips[i];
        if (!c.active) continue;

        c.life += dt;
        if (c.life >= c.maxLife) {
          c.active = false;
          continue;
        }

        if (!c.grounded) {
          c.vy -= 17.5 * dt;
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.z += c.vz * dt;
          c.rotX += dt * 9.5;
          c.rotY += dt * 7.2;
          c.rotZ += dt * 6.4;

          const floorY = getTerrainHeight(c.x, c.z) + 0.022;
          if (c.y <= floorY) {
            c.y = floorY;
            if (Math.abs(c.vy) > 1.4) {
              c.vy = -c.vy * 0.22;
              c.vx *= 0.45;
              c.vz *= 0.45;
            } else {
              c.vy = 0;
              c.vx = 0;
              c.vz = 0;
              c.rotX = 0;
              c.rotZ = 0;
              c.grounded = true;
            }
          }
        }

        // Stay crisp on the ground, then shrink smoothly in the final 0.75s
        const remaining = c.maxLife - c.life;
        const shrink = remaining < 0.75 ? Math.max(0.01, remaining / 0.75) : 1.0;
        _pos.set(c.x, c.y, c.z);
        _euler.set(c.rotX, c.rotY, c.rotZ);
        _quat.setFromEuler(_euler);
        _scale.setScalar(c.scale * shrink);
        _mat.compose(_pos, _quat, _scale);

        chipMesh.setMatrixAt(visibleChips, _mat);
        chipMesh.setColorAt(visibleChips, CHIP_TINTS[c.species]);
        visibleChips++;
      }

      for (let j = visibleChips; j < MAX_WOOD_CHIPS; j++) {
        chipMesh.setMatrixAt(j, _zeroMatrix);
      }
      chipMesh.instanceMatrix.needsUpdate = true;
      if (chipMesh.instanceColor) chipMesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group name="falling-and-logs-root">
      {/* Falling Pines */}
      <instancedMesh
        ref={fallPineTrunkRef}
        args={[assets.pine.trunk, assets.barkMaterial, MAX_FALLING_TREES]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={fallPineCanopyRef}
        args={[assets.pine.canopy, assets.staticCanopyMaterial, MAX_FALLING_TREES]}
        castShadow
        receiveShadow
      />

      {/* Falling Oaks */}
      <instancedMesh
        ref={fallOakTrunkRef}
        args={[assets.oak.trunk, assets.barkMaterial, MAX_FALLING_TREES]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={fallOakCanopyRef}
        args={[assets.oak.canopy, assets.staticCanopyMaterial, MAX_FALLING_TREES]}
        castShadow
        receiveShadow
      />

      {/* Falling Redwoods */}
      <instancedMesh
        ref={fallRedTrunkRef}
        args={[assets.redwood.trunk, assets.barkMaterial, MAX_FALLING_TREES]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={fallRedCanopyRef}
        args={[assets.redwood.canopy, assets.staticCanopyMaterial, MAX_FALLING_TREES]}
        castShadow
        receiveShadow
      />

      {/* Ground physical logs */}
      <instancedMesh
        ref={groundLogsRef}
        args={[assets.logGeometry, assets.stumpAndLogMaterial, MAX_GROUND_LOGS]}
        castShadow
        receiveShadow
      />

      {/* Leaf burst particles */}
      <instancedMesh
        ref={leavesRef}
        args={[assets.leafGeometry, assets.staticCanopyMaterial, MAX_LEAF_PARTICLES]}
      />

      {/* Ballistic Wood Chips & Sawdust Pool */}
      <instancedMesh
        ref={woodChipsRef}
        args={[chipGeo, chipMat, MAX_WOOD_CHIPS]}
        castShadow
      />
    </group>
  );
}
