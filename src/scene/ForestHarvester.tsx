import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HarvesterModel } from '../assets/toolAndMachineMeshes';
import { getTreeAssets, LOG_SCALES, LOG_TINTS } from '../assets/treeGeometries';
import {
  DROPOFF_CENTER_X,
  DROPOFF_CENTER_Z,
  DROPOFF_HALF_D,
  DROPOFF_HALF_W,
  FUEL_STATION_X,
  FUEL_STATION_Z,
  FUEL_ZONE_HALF_D,
  FUEL_ZONE_HALF_W,
  HALF_WORLD,
  SAWMILL_INTAKE_POS,
  TreeSpecies,
} from '../config/constants';
import { isActionHeld, isKeyCodeMatch } from '../config/keybindings';
import { getHarvesterSpec } from '../config/upgrades';
import { audioEngine } from '../engine/audioEngine';
import { STATIC_BOX_COLLIDERS } from '../engine/collisionSystem';
import { damageTree, getForestData, queryChoppableTargetsInRadius } from '../engine/forestData';
import { getTerrainHeight, sampleVehicleTerrainPose } from '../engine/terrainMath';
import { spawnFlyingLog, spawnWoodChips, worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

const MAX_CARGO_VISUAL = 80;
const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _harvPose = { y: 0, pitch: 0, roll: 0, forwardSlope: 0 };
const _nearbyBuf: number[] = [];

export function ForestHarvester() {
  const { camera, gl } = useThree();
  const forest = useMemo(() => getForestData(), []);
  const assets = useMemo(() => getTreeAssets(), []);

  const harvesterLevel = useGameStore((s) => s.harvesterLevel);

  const rootRef = useRef<THREE.Group>(null);
  const boomRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const sawDiscRef = useRef<THREE.Mesh>(null);
  const trackWheelRefs = useRef<Array<THREE.Group | null>>([]);
  const leftTrackSpinRef = useRef(0);
  const rightTrackSpinRef = useRef(0);
  const smoothYRef = useRef<number | null>(null);
  const smoothPitchRef = useRef(0);
  const smoothRollRef = useRef(0);
  const cargoMeshRef = useRef<THREE.InstancedMesh>(null);

  const keysRef = useRef<Set<string>>(new Set());
  const rightDragRef = useRef(false);
  const camYawOffsetRef = useRef(0);
  const camPitchRef = useRef(0.36);
  const camDistRef = useRef(15.5);
  const cutCooldownRef = useRef(0);
  const offloadTimerRef = useRef(0);
  const fuelBurnAccumRef = useRef(0);
  const lastInFuelZoneRef = useRef(false);

  useEffect(() => {
    worldSim.harvesterSpawned = harvesterLevel > 0;
    return () => {
      worldSim.harvesterSpawned = false;
      audioEngine.updateHarvesterEngine(false, 0);
    };
  }, [harvesterLevel]);

  useLayoutEffect(() => {
    const mesh = cargoMeshRef.current;
    if (!mesh) return;
    const c = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_CARGO_VISUAL; i++) {
      mesh.setMatrixAt(i, _zeroMatrix);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
  }, [harvesterLevel]);

  useEffect(() => {
    if (harvesterLevel <= 0) return;
    const canvas = gl.domElement;

    const clearInputs = () => {
      keysRef.current.clear();
      rightDragRef.current = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const s = useGameStore.getState();
      if (!s.inHarvester || s.settingsOpen || s.upgradeModalOpen || s.legalModalOpen) return;
      const kb = s.keybindings;

      if (isKeyCodeMatch(e.code, kb.vehicleToggle) && !e.repeat) {
        e.stopImmediatePropagation();
        clearInputs();
        // Place player safely to the left of the harvester cabin upon exit
        const exitX = worldSim.harvesterPos.x - Math.cos(worldSim.harvesterYaw) * 3.1;
        const exitZ = worldSim.harvesterPos.z + Math.sin(worldSim.harvesterYaw) * 3.1;
        worldSim.playerPos.set(exitX, getTerrainHeight(exitX, exitZ), exitZ);
        s.setInHarvester(false);
        audioEngine.updateHarvesterEngine(false, 0);
        return;
      }

      if (isKeyCodeMatch(e.code, kb.loadTruck) && !e.repeat) {
        s.useJerrycan();
        return;
      }

      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onMouseDown = (e: MouseEvent) => {
      const s = useGameStore.getState();
      if (!s.inHarvester || s.settingsOpen || s.upgradeModalOpen || s.legalModalOpen) return;
      if (e.target === canvas && (e.button === 2 || e.button === 1)) {
        rightDragRef.current = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2 || e.button === 1) rightDragRef.current = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      const s = useGameStore.getState();
      if (!s.inHarvester || !rightDragRef.current) return;
      camYawOffsetRef.current -= e.movementX * 0.0045;
      camPitchRef.current = Math.max(0.14, Math.min(1.05, camPitchRef.current + e.movementY * 0.0038));
    };

    const onWheel = (e: WheelEvent) => {
      const s = useGameStore.getState();
      if (!s.inHarvester || s.settingsOpen || s.upgradeModalOpen || s.legalModalOpen) return;
      camDistRef.current = Math.max(9.5, Math.min(28.0, camDistRef.current + e.deltaY * 0.01));
    };

    const onBlur = () => clearInputs();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('blur', onBlur);
    };
  }, [gl, harvesterLevel]);

  useFrame((state, rawDelta) => {
    if (harvesterLevel <= 0) return;
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    const spec = getHarvesterSpec(store.harvesterLevel);
    const driving =
      store.inHarvester && !store.settingsOpen && !store.upgradeModalOpen && !store.legalModalOpen;
    const keys = keysRef.current;

    if (!driving) {
      keys.clear();
      rightDragRef.current = false;
      audioEngine.updateHarvesterEngine(false, 0);
    }

    let throttle = 0;
    let cuttingNow = false;

    if (driving) {
      const kb = store.keybindings;
      let fwd = 0;
      let turn = 0;
      if (isActionHeld(keys, kb.moveForward) || keys.has('ArrowUp')) fwd += 1;
      if (isActionHeld(keys, kb.moveBack) || keys.has('ArrowDown')) fwd -= 0.78;
      if (isActionHeld(keys, kb.moveLeft) || keys.has('ArrowLeft')) turn += 1;
      if (isActionHeld(keys, kb.moveRight) || keys.has('ArrowRight')) turn -= 1;
      if (keys.has('KeyQ')) camYawOffsetRef.current += dt * 1.8;
      if (keys.has('KeyE')) camYawOffsetRef.current -= dt * 1.8;

      const hasFuel = store.harvesterFuel > 0.05;
      const turbo = hasFuel && isActionHeld(keys, kb.sprint);
      // If empty, Harvester crawls at 22% limp speed and cannot cut
      const moveSpeed = spec.driveSpeed * (hasFuel ? (turbo ? 1.42 : 1.0) : 0.22);
      throttle = Math.abs(fwd) * (hasFuel ? (turbo ? 1.4 : 1.0) : 0.2);

      worldSim.harvesterYaw += turn * (hasFuel ? 2.1 : 0.9) * dt;

      // Differential caterpillar track roller spin (left vs right tracks counter-rotate when turning!)
      const leftSpeed = fwd * moveSpeed - turn * 2.8;
      const rightSpeed = fwd * moveSpeed + turn * 2.8;
      leftTrackSpinRef.current += (leftSpeed / 0.34) * dt;
      rightTrackSpinRef.current += (rightSpeed / 0.34) * dt;
      for (let i = 0; i < 5; i++) {
        const lw = trackWheelRefs.current[i];
        if (lw) lw.rotation.x = leftTrackSpinRef.current;
        const rw = trackWheelRefs.current[5 + i];
        if (rw) rw.rotation.x = rightTrackSpinRef.current;
      }

      const sinY = Math.sin(worldSim.harvesterYaw);
      const cosY = Math.cos(worldSim.harvesterYaw);
      const stepX = sinY * fwd * moveSpeed * dt;
      const stepZ = cosY * fwd * moveSpeed * dt;

      // Clean per-axis sliding collision against main structures (never snags on stumps!)
      const checkStructureBlocked = (tx: number, tz: number) => {
        for (let i = 0; i < STATIC_BOX_COLLIDERS.length; i++) {
          const b = STATIC_BOX_COLLIDERS[i];
          if (Math.abs(tx - b.cx) < b.hx + 1.35 && Math.abs(tz - b.cz) < b.hz + 1.35) {
            return true;
          }
        }
        // Compact fuel pump island collider
        if (
          Math.abs(tx - (FUEL_STATION_X - 2.4)) < 2.0 &&
          Math.abs(tz - FUEL_STATION_Z) < 2.4
        ) {
          return true;
        }
        return false;
      };

      const bound = HALF_WORLD - 6.0;
      const rawX = worldSim.harvesterPos.x + stepX;
      const rawZ = worldSim.harvesterPos.z + stepZ;
      if (Math.abs(rawX) >= bound || Math.abs(rawZ) >= bound) {
        store.triggerEdgeMeme();
      }
      const tryX = Math.max(-bound, Math.min(bound, rawX));
      if (!checkStructureBlocked(tryX, worldSim.harvesterPos.z)) {
        worldSim.harvesterPos.x = tryX;
      }
      const tryZ = Math.max(-bound, Math.min(bound, rawZ));
      if (!checkStructureBlocked(worldSim.harvesterPos.x, tryZ)) {
        worldSim.harvesterPos.z = tryZ;
      }

      // Sync playerPos & yaw with harvester so shadows, minimap & dropoff triggers follow smoothly
      worldSim.playerPos.copy(worldSim.harvesterPos);
      worldSim.playerYaw = worldSim.harvesterYaw;
      audioEngine.updateHarvesterEngine(true, throttle, Math.abs(turn) > 0.05);

      // Front Multi-Tree Shredder Blade (progressive working ticks, never 1-frame instant delete!)
      const headWorldX = worldSim.harvesterPos.x + sinY * 4.3;
      const headWorldZ = worldSim.harvesterPos.z + cosY * 4.3;
      const includeStumps = store.gameMode === 'total';
      const nearCount = hasFuel
        ? queryChoppableTargetsInRadius(
            forest,
            headWorldX,
            headWorldZ,
            4.8,
            includeStumps,
            _nearbyBuf
          )
        : 0;

      cutCooldownRef.current = Math.max(0, cutCooldownRef.current - dt);
      if (nearCount > 0 && hasFuel) {
        cuttingNow = true;
        if (cutCooldownRef.current <= 0) {
          cutCooldownRef.current = 0.16;
          // Progressive damage per tick (~40% of spec.cutDamage) so trees visibly shake & shred before falling
          const tickDamage = Math.max(14, Math.round(spec.cutDamage * 0.42));
          const maxSimultaneous = Math.min(3, nearCount);
          for (let i = 0; i < maxSimultaneous; i++) {
            const idx = _nearbyBuf[i];
            spawnWoodChips(
              forest.species[idx] as TreeSpecies,
              forest.posX[idx],
              forest.posY[idx] + 1.15,
              forest.posZ[idx],
              -sinY,
              -cosY,
              6
            );
            const res = damageTree(forest, idx, tickDamage, sinY, cosY);
            if (res && res.felled) {
              const cargoLogs = res.species === TreeSpecies.Redwood ? 3 : 2;
              useGameStore.getState().addWoodGenerated(cargoLogs);
              for (let k = 0; k < cargoLogs; k++) {
                useGameStore.getState().pushHarvesterLog(res.species);
              }
            } else if (res && res.stumpCleared) {
              useGameStore.getState().addWoodGenerated(1);
              useGameStore.getState().pushHarvesterLog(res.species);
            }
          }
          audioEngine.playHarvesterCut();
        }
      }

      // Fuel consumption while moving or cutting (quantized to 0.5L store updates)
      const burnRate =
        (Math.abs(fwd) * (turbo ? 2.1 : 1.3) + (cuttingNow ? 0.85 : 0)) * spec.fuelEfficiency;
      if (burnRate > 0 && hasFuel) {
        fuelBurnAccumRef.current += burnRate * dt;
        if (fuelBurnAccumRef.current >= 0.5) {
          const toBurn = fuelBurnAccumRef.current;
          fuelBurnAccumRef.current = 0;
          store.consumeHarvesterFuel(toBurn);
        }
      }

      // Fuel Station Bay check (step out with F to grab the physical pump nozzle!)
      const inFuelBay =
        Math.abs(worldSim.harvesterPos.x - FUEL_STATION_X) <= FUEL_ZONE_HALF_W &&
        Math.abs(worldSim.harvesterPos.z - FUEL_STATION_Z) <= FUEL_ZONE_HALF_D;

      if (inFuelBay !== lastInFuelZoneRef.current) {
        lastInFuelZoneRef.current = inFuelBay;
        store.setInFuelZone(inFuelBay);
      }

      // Smooth 3rd-person follow camera behind Harvester
      const totalYaw = worldSim.harvesterYaw + Math.PI + camYawOffsetRef.current;
      const horiz = Math.cos(camPitchRef.current) * camDistRef.current;
      const camX = worldSim.harvesterPos.x + Math.sin(totalYaw) * horiz;
      const camZ = worldSim.harvesterPos.z + Math.cos(totalYaw) * horiz;
      let camY = worldSim.harvesterPos.y + 3.2 + Math.sin(camPitchRef.current) * camDistRef.current;
      const floorY = getTerrainHeight(camX, camZ) + 1.6;
      if (camY < floorY) camY = floorY;

      const lerp = Math.min(1, dt * 10);
      camera.position.x += (camX - camera.position.x) * lerp;
      camera.position.y += (camY - camera.position.y) * lerp;
      camera.position.z += (camZ - camera.position.z) * lerp;
      _lookTarget.set(
        worldSim.harvesterPos.x,
        worldSim.harvesterPos.y + 2.2,
        worldSim.harvesterPos.z
      );
      camera.lookAt(_lookTarget);
    }

    // 4-point terrain alignment (tracks pitch & roll smoothly on steep slopes with zero clipping)
    const hx = worldSim.harvesterPos.x;
    const hz = worldSim.harvesterPos.z;
    sampleVehicleTerrainPose(hx, hz, worldSim.harvesterYaw, 1.18, 1.65, -1.65, _harvPose);

    const alignLerp = Math.min(1, dt * 10);
    if (smoothYRef.current === null) {
      smoothYRef.current = _harvPose.y;
      smoothPitchRef.current = _harvPose.pitch;
      smoothRollRef.current = _harvPose.roll;
    } else {
      smoothYRef.current += (_harvPose.y - smoothYRef.current) * alignLerp;
      smoothPitchRef.current += (_harvPose.pitch - smoothPitchRef.current) * alignLerp;
      smoothRollRef.current += (_harvPose.roll - smoothRollRef.current) * alignLerp;
    }

    const hy = smoothYRef.current;
    worldSim.harvesterPos.y = hy;

    if (rootRef.current) {
      rootRef.current.position.set(hx, hy, hz);
      rootRef.current.rotation.order = 'YXZ';
      rootRef.current.rotation.set(
        smoothPitchRef.current,
        worldSim.harvesterYaw,
        smoothRollRef.current
      );
    }

    // Animate boom arm & felling head when cutting
    if (boomRef.current) {
      const targetPitch = cuttingNow ? 0.14 + Math.sin(state.clock.elapsedTime * 12) * 0.05 : 0;
      boomRef.current.rotation.x += (targetPitch - boomRef.current.rotation.x) * Math.min(1, dt * 10);
    }
    if (sawDiscRef.current) {
      sawDiscRef.current.rotation.y += dt * (cuttingNow ? 26.0 : driving ? 8.0 : 0.0);
    }

    // Drop-off Zone rapid unloading when Harvester enters Piazzola Scarico Legna
    const inDropoff =
      Math.abs(hx - DROPOFF_CENTER_X) <= DROPOFF_HALF_W + 2.2 &&
      Math.abs(hz - DROPOFF_CENTER_Z) <= DROPOFF_HALF_D + 2.2;
    if (driving) {
      worldSim.inDropoffZone = inDropoff;
    }

    if (inDropoff && store.harvesterCargo.length > 0) {
      offloadTimerRef.current -= dt;
      if (offloadTimerRef.current <= 0) {
        offloadTimerRef.current = 0.065;
        const popped = store.popHarvesterLog();
        if (popped !== null) {
          spawnFlyingLog(
            popped,
            hx,
            hy + 2.3,
            hz,
            SAWMILL_INTAKE_POS[0],
            SAWMILL_INTAKE_POS[1],
            SAWMILL_INTAKE_POS[2],
            worldSim.harvesterYaw
          );
        }
      }
    }

    // Render Cargo Bunk stacked logs (InstancedMesh)
    const cargoMesh = cargoMeshRef.current;
    if (cargoMesh) {
      const cargo = useGameStore.getState().harvesterCargo;
      const cols = 4;
      for (let i = 0; i < MAX_CARGO_VISUAL; i++) {
        if (i < cargo.length) {
          const sp = cargo[i];
          const [sx, sy, sz] = LOG_SCALES[sp];
          const row = Math.floor(i / cols);
          const col = i % cols;
          const xOff = (col - 1.5) * 0.42;
          const yOff = 1.78 + Math.min(8, row) * 0.24;
          const zOff = -0.32 + ((row % 2) - 0.5) * 0.12;

          _pos.set(xOff, yOff, zOff);
          _euler.set(0, Math.PI * 0.5, 0);
          _quat.setFromEuler(_euler);
          _scale.set(sx * 0.65, sy * 0.65, sz * 0.65);
          _mat.compose(_pos, _quat, _scale);
          cargoMesh.setMatrixAt(i, _mat);
          cargoMesh.setColorAt(i, LOG_TINTS[sp]);
        } else {
          cargoMesh.setMatrixAt(i, _zeroMatrix);
        }
      }
      cargoMesh.instanceMatrix.needsUpdate = true;
      if (cargoMesh.instanceColor) cargoMesh.instanceColor.needsUpdate = true;
    }
  });

  if (harvesterLevel <= 0) return null;

  return (
    <group ref={rootRef} name="forest-harvester">
      <HarvesterModel
        boomRef={boomRef}
        headRef={headRef}
        sawDiscRef={sawDiscRef}
        trackWheelRefs={trackWheelRefs}
      />
      <instancedMesh
        ref={cargoMeshRef}
        args={[assets.logGeometry, assets.stumpAndLogMaterial, MAX_CARGO_VISUAL]}
        castShadow
      />
    </group>
  );
}
