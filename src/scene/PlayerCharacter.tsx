import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getTreeAssets } from '../assets/treeGeometries';
import {
  DROPOFF_CENTER_X,
  DROPOFF_CENTER_Z,
  DROPOFF_HALF_D,
  DROPOFF_HALF_W,
  SAWMILL_INTAKE_POS,
  TreeSpecies,
} from '../config/constants';
import { getSpeedMultiplier, getToolSpec } from '../config/upgrades';
import { resolvePlayerCollisions } from '../engine/collisionSystem';
import { damageTree, getForestData, queryTreesInRadius } from '../engine/forestData';
import { getTerrainHeight } from '../engine/terrainMath';
import { MAX_GROUND_LOGS, spawnFlyingLog, worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';
import { LOG_SCALES, LOG_TINTS } from './FallingAndLogs';

const MAX_SHOULDER_VISUAL = 40;
const WALK_SPEED = 6.8;
const SPRINT_SPEED = 11.4;
const JUMP_VELOCITY = 8.4;
const GRAVITY = 23.0;
const KIOSK_X = 8.4;
const KIOSK_Z = -5.2;
const KIOSK_INTERACT_RADIUS = 5.2;

const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _nearbyBuf: number[] = [];

function normalizeAngleDiff(a: number, b: number): number {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function PlayerCharacter() {
  const { camera, gl } = useThree();
  const forest = useMemo(() => getForestData(), []);
  const assets = useMemo(() => getTreeAssets(), []);

  // Only subscribe to toolTier (changes rarely on upgrade purchase) to render the active 3D tool mesh
  const toolTier = useGameStore((s) => s.toolTier);

  // Scene graph refs (mutated in useFrame, zero useState)
  const playerGroupRef = useRef<THREE.Group>(null);
  const bodyMeshGroupRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const handToolRef = useRef<THREE.Group>(null);
  const shoulderLogsRef = useRef<THREE.InstancedMesh>(null);
  const fpToolGroupRef = useRef<THREE.Group>(null);
  const fpToolSwingRef = useRef<THREE.Group>(null);

  // Input & physics state refs
  const keysRef = useRef<Set<string>>(new Set());
  const mouseDownLeftRef = useRef(false);
  const mouseDownRightRef = useRef(false);

  const camYawRef = useRef(0);
  const camPitchRef = useRef(0.32);
  const camDistRef = useRef(10.5);
  const velYRef = useRef(0);
  const groundedRef = useRef(true);
  const walkPhaseRef = useRef(0);
  const chopCooldownRef = useRef(0);
  const swingAnimRef = useRef(0);
  const offloadTimerRef = useRef(0);
  const lastTargetKeyRef = useRef<string>('');
  const lastNearKioskRef = useRef(false);

  // Shared matte PBR materials for the stylized lumberjack & evolved tools
  const mats = useMemo(
    () => ({
      flannelRed: new THREE.MeshStandardMaterial({
        color: '#a82c26',
        roughness: 0.93,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      flannelYoke: new THREE.MeshStandardMaterial({
        color: '#781f1b',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      flannelDark: new THREE.MeshStandardMaterial({
        color: '#252d38',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      jeans: new THREE.MeshStandardMaterial({
        color: '#2b4769',
        roughness: 0.93,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      boots: new THREE.MeshStandardMaterial({
        color: '#342419',
        roughness: 0.9,
        metalness: 0.02,
        envMapIntensity: 0.2,
      }),
      bootSole: new THREE.MeshStandardMaterial({
        color: '#1b1612',
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.15,
      }),
      skin: new THREE.MeshStandardMaterial({
        color: '#e2b591',
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      beard: new THREE.MeshStandardMaterial({
        color: '#4a3222',
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      beanie: new THREE.MeshStandardMaterial({
        color: '#c96f18',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      beanieRim: new THREE.MeshStandardMaterial({
        color: '#9e5310',
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      beltBuckle: new THREE.MeshStandardMaterial({
        color: '#d4a648',
        roughness: 0.45,
        metalness: 0.65,
        envMapIntensity: 0.35,
      }),
      axeHandle: new THREE.MeshStandardMaterial({
        color: '#8f6239',
        roughness: 0.89,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      axeHandleDark: new THREE.MeshStandardMaterial({
        color: '#523824',
        roughness: 0.9,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      axeGrip: new THREE.MeshStandardMaterial({
        color: '#27272a',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.16,
      }),
      axePoll: new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.52,
        metalness: 0.68,
        envMapIntensity: 0.32,
      }),
      axeSteel: new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.36,
        metalness: 0.78,
        envMapIntensity: 0.4,
      }),
      axeEdge: new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        roughness: 0.2,
        metalness: 0.92,
        envMapIntensity: 0.55,
      }),
      chainsawOrange: new THREE.MeshStandardMaterial({
        color: '#ea580c',
        roughness: 0.72,
        metalness: 0.08,
        envMapIntensity: 0.25,
      }),
      chainsawProRed: new THREE.MeshStandardMaterial({
        color: '#b91c1c',
        roughness: 0.68,
        metalness: 0.14,
        envMapIntensity: 0.28,
      }),
      chainsawTurbo: new THREE.MeshStandardMaterial({
        color: '#059669',
        roughness: 0.58,
        metalness: 0.28,
        envMapIntensity: 0.32,
      }),
      chainDark: new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.62,
        metalness: 0.55,
        envMapIntensity: 0.28,
      }),
    }),
    []
  );

  useLayoutEffect(() => {
    const mesh = shoulderLogsRef.current;
    if (!mesh) return;
    const c = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_SHOULDER_VISUAL; i++) {
      mesh.setMatrixAt(i, _zeroMatrix);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
  }, []);

  useEffect(() => {
    const canvas = gl.domElement;

    const clearInputs = () => {
      keysRef.current.clear();
      mouseDownLeftRef.current = false;
      mouseDownRightRef.current = false;
    };

    const tryManualPickup = () => {
      const store = useGameStore.getState();
      if (store.carriedLogs.length >= store.shoulderCapacity) return;
      const px = worldSim.playerPos.x;
      const pz = worldSim.playerPos.z;
      for (let i = 0; i < MAX_GROUND_LOGS; i++) {
        const log = worldSim.groundLogs[i];
        if (!log.active) continue;
        const dx = px - log.x;
        const dz = pz - log.z;
        if (dx * dx + dz * dz <= 4.4 * 4.4) {
          if (useGameStore.getState().pushCarriedLog(log.species)) {
            log.active = false;
            if (useGameStore.getState().carriedLogs.length >= store.shoulderCapacity) break;
          }
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const state = useGameStore.getState();

      if (e.code === 'Escape') {
        if (state.settingsOpen) {
          clearInputs();
          state.setSettingsOpen(false);
        } else if (state.upgradeModalOpen) {
          clearInputs();
          state.setUpgradeModalOpen(false);
        }
        return;
      }

      if (e.code === 'KeyU' && !e.repeat) {
        clearInputs();
        state.setUpgradeModalOpen(!state.upgradeModalOpen);
        return;
      }

      if (state.settingsOpen || state.upgradeModalOpen) return;

      if (e.code === 'KeyV' && !e.repeat) {
        const nextMode = state.cameraMode === 'third' ? 'first' : 'third';
        clearInputs();
        state.setCameraMode(nextMode);
        if (nextMode === 'third') {
          if (document.pointerLockElement === canvas) {
            document.exitPointerLock();
          }
          camPitchRef.current = Math.max(0.15, Math.min(0.65, camPitchRef.current));
        } else {
          camPitchRef.current = 0.0;
        }
        return;
      }

      if (e.code === 'KeyE' && !e.repeat) {
        if (state.nearUpgradeKiosk) {
          clearInputs();
          state.setUpgradeModalOpen(true);
          return;
        }
        tryManualPickup();
      }

      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onMouseDown = (e: MouseEvent) => {
      const state = useGameStore.getState();
      if (state.settingsOpen || state.upgradeModalOpen) return;
      if (e.target !== canvas) return;

      if (state.cameraMode === 'first' && document.pointerLockElement !== canvas) {
        canvas.requestPointerLock?.();
      }

      if (e.button === 0) {
        mouseDownLeftRef.current = true;
      } else if (e.button === 2 || e.button === 1) {
        mouseDownRightRef.current = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) mouseDownLeftRef.current = false;
      if (e.button === 2 || e.button === 1) mouseDownRightRef.current = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      const state = useGameStore.getState();
      if (state.settingsOpen || state.upgradeModalOpen) return;

      if (state.cameraMode === 'first') {
        if (document.pointerLockElement === canvas || mouseDownRightRef.current) {
          camYawRef.current -= e.movementX * 0.0024;
          camPitchRef.current = Math.max(
            -1.25,
            Math.min(1.15, camPitchRef.current - e.movementY * 0.0022)
          );
        }
      } else if (mouseDownRightRef.current) {
        camYawRef.current -= e.movementX * 0.0045;
        camPitchRef.current = Math.max(
          0.08,
          Math.min(1.12, camPitchRef.current + e.movementY * 0.0038)
        );
      }
    };

    const onWheel = (e: WheelEvent) => {
      const state = useGameStore.getState();
      if (state.settingsOpen || state.upgradeModalOpen) return;
      if (state.cameraMode !== 'third') return;
      camDistRef.current = Math.max(5.5, Math.min(24.0, camDistRef.current + e.deltaY * 0.008));
    };

    const onContextMenu = (e: MouseEvent) => {
      if (e.target === canvas) e.preventDefault();
    };

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === canvas;
      useGameStore.getState().setPointerLocked(locked);
      if (!locked) {
        clearInputs();
      }
    };

    const onBlur = () => clearInputs();
    const onVisibilityChange = () => {
      if (document.hidden) clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
    };
  }, [gl]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    const keys = keysRef.current;
    const modalOpen = store.settingsOpen || store.upgradeModalOpen;

    if (modalOpen) {
      keys.clear();
      mouseDownLeftRef.current = false;
      mouseDownRightRef.current = false;
    }

    const isFirstPerson = store.cameraMode === 'first';
    const tool = getToolSpec(store.toolTier);
    const speedMult = getSpeedMultiplier(store.speedLevel);

    // 1. Q / E horizontal orbit in 3rd person
    if (!isFirstPerson && !modalOpen) {
      if (keys.has('KeyQ')) camYawRef.current += dt * 1.9;
      if (keys.has('KeyE') && !store.nearUpgradeKiosk) camYawRef.current -= dt * 1.9;
    }

    // 2. Movement input scaled by live Speed Upgrade multiplier
    let moveForward = 0;
    let moveRight = 0;
    if (!modalOpen) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveRight += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveRight -= 1;
    }

    const inputLen = Math.hypot(moveForward, moveRight);
    const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const targetSpeed = inputLen > 0 ? (sprinting ? SPRINT_SPEED : WALK_SPEED) * speedMult : 0;

    if (inputLen > 0) {
      const nf = moveForward / inputLen;
      const nr = moveRight / inputLen;
      const sinY = Math.sin(camYawRef.current);
      const cosY = Math.cos(camYawRef.current);
      const dirX = -sinY * nf + cosY * nr;
      const dirZ = -cosY * nf - sinY * nr;

      worldSim.playerPos.x += dirX * targetSpeed * dt;
      worldSim.playerPos.z += dirZ * targetSpeed * dt;

      const desiredYaw = Math.atan2(dirX, dirZ);
      worldSim.playerYaw += normalizeAngleDiff(desiredYaw, worldSim.playerYaw) * Math.min(1, dt * 12);
    } else if (isFirstPerson) {
      worldSim.playerYaw = camYawRef.current + Math.PI;
    }

    worldSim.playerSpeed = targetSpeed;

    // Resolve all solid collisions (Sawmill walls/pillars/conveyor/bin, Drop-off sign, Log Stack, Kiosk, Trees & Stumps)
    resolvePlayerCollisions(worldSim.playerPos, 0.42, forest);

    // Upgrade Kiosk proximity check (updates Zustand only on boolean flip)
    const kioskDistSq =
      (worldSim.playerPos.x - KIOSK_X) ** 2 + (worldSim.playerPos.z - KIOSK_Z) ** 2;
    const nearKiosk = kioskDistSq <= KIOSK_INTERACT_RADIUS * KIOSK_INTERACT_RADIUS;
    if (nearKiosk !== lastNearKioskRef.current) {
      lastNearKioskRef.current = nearKiosk;
      store.setNearUpgradeKiosk(nearKiosk);
    }

    // Query nearby living trees for chopping target selection using live tool.range
    const nearCount = queryTreesInRadius(
      forest,
      worldSim.playerPos.x,
      worldSim.playerPos.z,
      tool.range,
      _nearbyBuf
    );

    // 3. Jump & terrain height anchoring
    if (keys.has('Space') && groundedRef.current && !modalOpen) {
      velYRef.current = JUMP_VELOCITY;
      groundedRef.current = false;
    }

    velYRef.current -= GRAVITY * dt;
    worldSim.playerPos.y += velYRef.current * dt;

    const groundY = getTerrainHeight(worldSim.playerPos.x, worldSim.playerPos.z);
    if (worldSim.playerPos.y <= groundY) {
      worldSim.playerPos.y = groundY;
      velYRef.current = 0;
      groundedRef.current = true;
    }

    // 4. Tree targeting within live tool.range
    let bestIdx = -1;
    let bestScore = Infinity;
    const lookX = isFirstPerson ? -Math.sin(camYawRef.current) : Math.sin(worldSim.playerYaw);
    const lookZ = isFirstPerson ? -Math.cos(camYawRef.current) : Math.cos(worldSim.playerYaw);

    for (let i = 0; i < nearCount; i++) {
      const idx = _nearbyBuf[i];
      const dx = forest.posX[idx] - worldSim.playerPos.x;
      const dz = forest.posZ[idx] - worldSim.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > tool.range) continue;

      const dot = dist > 0.001 ? (dx / dist) * lookX + (dz / dist) * lookZ : 1;
      if (isFirstPerson && dot < 0.45) continue;

      const score = dist - dot * 1.6;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }

    const targetKey = bestIdx >= 0 ? `${bestIdx}:${Math.ceil(forest.hp[bestIdx])}` : '';
    if (targetKey !== lastTargetKeyRef.current) {
      lastTargetKeyRef.current = targetKey;
      if (bestIdx >= 0) {
        store.setTargetTree({
          treeIdx: bestIdx,
          species: forest.species[bestIdx] as TreeSpecies,
          hp: Math.ceil(forest.hp[bestIdx]),
          maxHp: Math.ceil(forest.maxHp[bestIdx]),
        });
      } else {
        store.setTargetTree(null);
      }
    }

    // 5. Chopping / Chainsawing action using live tool.damage & tool.cooldown
    chopCooldownRef.current = Math.max(0, chopCooldownRef.current - dt);
    swingAnimRef.current = Math.max(0, swingAnimRef.current - dt * 3.4);

    const wantsChop = (mouseDownLeftRef.current || keys.has('KeyF')) && !modalOpen;
    if (wantsChop && chopCooldownRef.current <= 0) {
      chopCooldownRef.current = tool.cooldown;
      swingAnimRef.current = 1.0;

      if (bestIdx >= 0) {
        const dx = forest.posX[bestIdx] - worldSim.playerPos.x;
        const dz = forest.posZ[bestIdx] - worldSim.playerPos.z;
        if (!isFirstPerson) {
          worldSim.playerYaw = Math.atan2(dx, dz);
        }
        const res = damageTree(forest, bestIdx, tool.damage, dx, dz);
        if (res) {
          if (res.felled) {
            lastTargetKeyRef.current = '';
            store.setTargetTree(null);
          } else {
            lastTargetKeyRef.current = `${bestIdx}:${Math.ceil(res.hp)}`;
            store.setTargetTree({
              treeIdx: bestIdx,
              species: res.species,
              hp: Math.ceil(res.hp),
              maxHp: Math.ceil(res.maxHp),
            });
          }
        }
      }
    }

    // 6. Sawmill Drop-Off Zone unloading (scales speed slightly for larger stacks)
    const inDropoff =
      Math.abs(worldSim.playerPos.x - DROPOFF_CENTER_X) <= DROPOFF_HALF_W &&
      Math.abs(worldSim.playerPos.z - DROPOFF_CENTER_Z) <= DROPOFF_HALF_D;
    worldSim.inDropoffZone = inDropoff;

    if (inDropoff && store.carriedLogs.length > 0) {
      offloadTimerRef.current -= dt;
      if (offloadTimerRef.current <= 0) {
        // Faster offload cadence when carrying large stacks so unloading 20-40 logs feels snappy!
        offloadTimerRef.current = store.carriedLogs.length > 10 ? 0.085 : 0.13;
        const logIndex = store.carriedLogs.length - 1;
        const popped = store.popCarriedLog();
        if (popped !== null) {
          const backX = -Math.sin(worldSim.playerYaw) * 0.45;
          const backZ = -Math.cos(worldSim.playerYaw) * 0.45;
          const stackRow = Math.floor(logIndex / 3);
          spawnFlyingLog(
            popped,
            worldSim.playerPos.x + backX,
            worldSim.playerPos.y + 1.55 + Math.min(2.2, stackRow * 0.28),
            worldSim.playerPos.z + backZ,
            SAWMILL_INTAKE_POS[0],
            SAWMILL_INTAKE_POS[1],
            SAWMILL_INTAKE_POS[2],
            worldSim.playerYaw
          );
        }
      }
    } else {
      offloadTimerRef.current = 0.05;
    }

    // 7. Update 3D character transform, limb animation & dynamic 40-log shoulder stack
    const playerGroup = playerGroupRef.current;
    if (playerGroup) {
      playerGroup.position.copy(worldSim.playerPos);
      playerGroup.rotation.y = worldSim.playerYaw;
    }

    if (bodyMeshGroupRef.current) {
      bodyMeshGroupRef.current.visible = !isFirstPerson;
    }

    if (targetSpeed > 0.1 && groundedRef.current) {
      walkPhaseRef.current += dt * (sprinting ? 13.5 : 9.2) * Math.min(1.4, speedMult);
    } else {
      walkPhaseRef.current *= Math.max(0, 1 - dt * 10);
    }

    const stride = targetSpeed > 0.1 && groundedRef.current ? Math.sin(walkPhaseRef.current) : 0;
    const legAmp = sprinting ? 0.72 : 0.48;
    const swingWave = Math.sin(swingAnimRef.current * Math.PI);
    const chainsawVib =
      tool.isChainsaw && wantsChop ? Math.sin(state.clock.elapsedTime * 68) * 0.04 : 0;

    if (leftLegRef.current) leftLegRef.current.rotation.x = stride * legAmp;
    if (rightLegRef.current) rightLegRef.current.rotation.x = -stride * legAmp;
    if (leftArmRef.current) leftArmRef.current.rotation.x = -stride * legAmp * 0.8;
    if (rightArmRef.current) {
      if (tool.isChainsaw) {
        rightArmRef.current.rotation.x = wantsChop
          ? -0.95 + chainsawVib * 2.5
          : -0.45 + stride * legAmp * 0.35;
      } else {
        rightArmRef.current.rotation.x =
          swingAnimRef.current > 0
            ? -1.55 * swingWave + 0.35
            : stride * legAmp * 0.65 - 0.15;
      }
    }
    if (handToolRef.current) {
      handToolRef.current.position.x = chainsawVib * 0.6;
    }

    // Dynamic Shoulder Log Stack (supports 1..40 logs cleanly in compact multi-column rows!)
    const stackMesh = shoulderLogsRef.current;
    const carried = useGameStore.getState().carriedLogs;
    if (stackMesh) {
      const count = carried.length;
      const swayZ = stride * 0.04;
      const swayX = Math.abs(stride) * 0.025;
      // Compact bundle geometry when carrying > 4 logs so 10-40 logs look monumental without clipping
      const compact = count > 4;
      const cols = count > 14 ? 3 : compact ? 2 : 1;
      const logScaleMult = count > 18 ? 0.62 : compact ? 0.7 : 0.78;
      const rowHeight = count > 18 ? 0.24 : compact ? 0.27 : 0.33;
      const depthSpacing = count > 18 ? 0.25 : 0.28;

      for (let i = 0; i < MAX_SHOULDER_VISUAL; i++) {
        if (i < count && !isFirstPerson) {
          const sp = carried[i];
          const [sx, sy, sz] = LOG_SCALES[sp];
          const row = Math.floor(i / cols);
          const col = i % cols;
          const colCenter = (cols - 1) * 0.5;
          const depthOff = -0.34 - (col - colCenter) * depthSpacing - row * 0.015;
          const heightOffset = 1.46 + row * rowHeight;
          const swayFactor = 1 + Math.min(2.2, row * 0.18);

          _pos.set(swayZ * swayFactor, heightOffset, depthOff);
          _euler.set(0.08 + swayX * swayFactor, 0, swayZ * swayFactor * 1.2);
          _quat.setFromEuler(_euler);
          _scale.set(sx * logScaleMult, sy * logScaleMult, sz * logScaleMult);
          _mat.compose(_pos, _quat, _scale);

          stackMesh.setMatrixAt(i, _mat);
          stackMesh.setColorAt(i, LOG_TINTS[sp]);
        } else {
          stackMesh.setMatrixAt(i, _zeroMatrix);
        }
      }
      stackMesh.instanceMatrix.needsUpdate = true;
      if (stackMesh.instanceColor) stackMesh.instanceColor.needsUpdate = true;
    }

    // 8. Update Camera (3rd Person smooth orbit vs 1st Person eye-level + evolved viewmodel)
    if (isFirstPerson) {
      const eyeY = worldSim.playerPos.y + 1.66 + Math.abs(stride) * 0.045;
      camera.position.set(worldSim.playerPos.x, eyeY, worldSim.playerPos.z);
      _euler.set(camPitchRef.current, camYawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);

      if (fpToolGroupRef.current) {
        fpToolGroupRef.current.visible = true;
        _camForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
        _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);

        const bobX = stride * 0.02 + chainsawVib * 0.35;
        const bobY = Math.abs(stride) * 0.022 + chainsawVib * 0.45;
        fpToolGroupRef.current.position
          .copy(camera.position)
          .addScaledVector(_camForward, tool.isChainsaw ? 0.68 : 0.72)
          .addScaledVector(_camRight, 0.34 + bobX)
          .addScaledVector(_camUp, -0.28 - bobY);
        fpToolGroupRef.current.quaternion.copy(camera.quaternion);

        if (fpToolSwingRef.current) {
          if (tool.isChainsaw) {
            fpToolSwingRef.current.rotation.set(
              wantsChop ? -0.15 + chainsawVib : 0.05,
              wantsChop ? 0.08 : 0.16,
              chainsawVib * 1.4
            );
          } else {
            fpToolSwingRef.current.rotation.set(
              -0.25 - swingWave * 1.15,
              0.25 - swingWave * 0.35,
              0.12 + swingWave * 0.45
            );
          }
        }
      }
    } else {
      if (fpToolGroupRef.current) {
        fpToolGroupRef.current.visible = false;
      }

      const dist = camDistRef.current;
      const pitch = camPitchRef.current;
      const yaw = camYawRef.current;

      const horizDist = Math.cos(pitch) * dist;
      const camX = worldSim.playerPos.x + Math.sin(yaw) * horizDist;
      const camZ = worldSim.playerPos.z + Math.cos(yaw) * horizDist;
      let camY = worldSim.playerPos.y + 1.85 + Math.sin(pitch) * dist;

      const camFloorY = getTerrainHeight(camX, camZ) + 1.25;
      if (camY < camFloorY) camY = camFloorY;

      const lerpFactor = Math.min(1, dt * 14);
      camera.position.x += (camX - camera.position.x) * lerpFactor;
      camera.position.y += (camY - camera.position.y) * lerpFactor;
      camera.position.z += (camZ - camera.position.z) * lerpFactor;

      // Gently raise lookAt target for tall shoulder stacks so 10-40 logs stay cleanly framed
      const stackLift = Math.min(0.95, carried.length * 0.025);
      _lookTarget.set(
        worldSim.playerPos.x,
        worldSim.playerPos.y + 1.75 + stackLift,
        worldSim.playerPos.z
      );
      camera.lookAt(_lookTarget);
    }
  });

  const isChainsaw = toolTier >= 3;
  const chainsawBodyMat =
    toolTier === 3 ? mats.chainsawOrange : toolTier === 4 ? mats.chainsawProRed : mats.chainsawTurbo;
  const chainsawBarLen = toolTier === 3 ? 0.58 : toolTier === 4 ? 0.72 : 0.86;

  return (
    <>
      {/* 3rd-Person Playable Lumberjack + Dynamic Shoulder Log Stack */}
      <group ref={playerGroupRef} name="player-character">
        <group ref={bodyMeshGroupRef}>
          {/* Torso */}
          <mesh position={[0, 1.18, 0]} castShadow receiveShadow material={mats.flannelRed}>
            <boxGeometry args={[0.56, 0.68, 0.3]} />
          </mesh>
          <mesh position={[0, 1.44, 0]} castShadow material={mats.flannelYoke}>
            <boxGeometry args={[0.59, 0.16, 0.32]} />
          </mesh>
          <mesh position={[0, 1.54, 0]} material={mats.skin}>
            <cylinderGeometry args={[0.09, 0.1, 0.12, 8]} />
          </mesh>
          <mesh position={[0, 0.84, 0]} castShadow material={mats.flannelDark}>
            <boxGeometry args={[0.58, 0.09, 0.32]} />
          </mesh>
          <mesh position={[0, 0.84, 0.165]} material={mats.beltBuckle}>
            <boxGeometry args={[0.1, 0.075, 0.02]} />
          </mesh>
          <mesh position={[0, 0.74, 0]} castShadow material={mats.jeans}>
            <boxGeometry args={[0.52, 0.14, 0.28]} />
          </mesh>

          {/* Head & Clean Forestry Beanie */}
          <group position={[0, 1.72, 0]}>
            <mesh castShadow receiveShadow material={mats.skin}>
              <boxGeometry args={[0.34, 0.32, 0.34]} />
            </mesh>
            <mesh position={[0, -0.09, 0.175]} material={mats.beard}>
              <boxGeometry args={[0.3, 0.14, 0.03]} />
            </mesh>
            <mesh position={[-0.075, 0.03, 0.172]} material={mats.flannelDark}>
              <boxGeometry args={[0.045, 0.045, 0.015]} />
            </mesh>
            <mesh position={[0.075, 0.03, 0.172]} material={mats.flannelDark}>
              <boxGeometry args={[0.045, 0.045, 0.015]} />
            </mesh>
            <mesh position={[0, 0.185, 0]} castShadow material={mats.beanieRim}>
              <boxGeometry args={[0.37, 0.07, 0.37]} />
            </mesh>
            <mesh position={[0, 0.265, -0.01]} castShadow material={mats.beanie}>
              <boxGeometry args={[0.33, 0.11, 0.33]} />
            </mesh>
          </group>

          {/* Left Leg */}
          <group ref={leftLegRef} position={[-0.14, 0.72, 0]}>
            <mesh position={[0, -0.27, 0]} castShadow receiveShadow material={mats.jeans}>
              <boxGeometry args={[0.21, 0.52, 0.23]} />
            </mesh>
            <mesh position={[0, -0.59, 0.03]} castShadow material={mats.boots}>
              <boxGeometry args={[0.22, 0.18, 0.3]} />
            </mesh>
            <mesh position={[0, -0.695, 0.03]} material={mats.bootSole}>
              <boxGeometry args={[0.23, 0.04, 0.32]} />
            </mesh>
          </group>

          {/* Right Leg */}
          <group ref={rightLegRef} position={[0.14, 0.72, 0]}>
            <mesh position={[0, -0.27, 0]} castShadow receiveShadow material={mats.jeans}>
              <boxGeometry args={[0.21, 0.52, 0.23]} />
            </mesh>
            <mesh position={[0, -0.59, 0.03]} castShadow material={mats.boots}>
              <boxGeometry args={[0.22, 0.18, 0.3]} />
            </mesh>
            <mesh position={[0, -0.695, 0.03]} material={mats.bootSole}>
              <boxGeometry args={[0.23, 0.04, 0.32]} />
            </mesh>
          </group>

          {/* Left Arm */}
          <group ref={leftArmRef} position={[-0.37, 1.42, 0]}>
            <mesh position={[0, -0.25, 0]} castShadow material={mats.flannelRed}>
              <boxGeometry args={[0.17, 0.5, 0.17]} />
            </mesh>
            <mesh position={[0, -0.54, 0]} castShadow material={mats.skin}>
              <boxGeometry args={[0.14, 0.13, 0.14]} />
            </mesh>
          </group>

          {/* Right Arm + Evolved Tool (Tier 1-2 Axe, Tier 3-5 Chainsaw) */}
          <group ref={rightArmRef} position={[0.37, 1.42, 0]}>
            <mesh position={[0, -0.25, 0]} castShadow material={mats.flannelRed}>
              <boxGeometry args={[0.17, 0.5, 0.17]} />
            </mesh>
            <mesh position={[0, -0.54, 0]} castShadow material={mats.skin}>
              <boxGeometry args={[0.14, 0.13, 0.14]} />
            </mesh>

            <group ref={handToolRef}>
              {!isChainsaw ? (
                /* Tier 1 & Tier 2 Axes */
                <group position={[0, -0.54, 0.16]} rotation={[Math.PI * 0.42, 0, 0]}>
                  <mesh
                    position={[0, 0.34, 0]}
                    castShadow
                    material={toolTier === 2 ? mats.axeHandleDark : mats.axeHandle}
                  >
                    <cylinderGeometry args={[0.028, 0.036, 0.94, 8]} />
                  </mesh>
                  <mesh position={[0, -0.02, 0]} material={mats.axeGrip}>
                    <cylinderGeometry args={[0.039, 0.041, 0.24, 8]} />
                  </mesh>
                  {toolTier === 2 && (
                    <mesh position={[0, 0.6, 0]} material={mats.beltBuckle}>
                      <cylinderGeometry args={[0.038, 0.038, 0.08, 8]} />
                    </mesh>
                  )}
                  <mesh position={[0, 0.72, -0.02]} castShadow material={mats.axePoll}>
                    <boxGeometry args={[0.075, 0.15, 0.16]} />
                  </mesh>
                  <mesh position={[0, 0.72, 0.13]} castShadow material={mats.axeSteel}>
                    <boxGeometry
                      args={[0.038, toolTier === 2 ? 0.27 : 0.22, toolTier === 2 ? 0.22 : 0.18]}
                    />
                  </mesh>
                  <mesh position={[0, 0.72, toolTier === 2 ? 0.25 : 0.23]} material={mats.axeEdge}>
                    <boxGeometry args={[0.016, toolTier === 2 ? 0.29 : 0.24, 0.035]} />
                  </mesh>
                </group>
              ) : (
                /* Tier 3-5 Chainsaws */
                <group position={[0, -0.52, 0.28]}>
                  {/* Engine housing */}
                  <mesh position={[0, 0, 0]} castShadow material={chainsawBodyMat}>
                    <boxGeometry args={[0.24, 0.24, 0.38]} />
                  </mesh>
                  {/* Rear & top wrap handle */}
                  <mesh position={[0, 0.16, -0.02]} material={mats.axeGrip}>
                    <boxGeometry args={[0.26, 0.05, 0.24]} />
                  </mesh>
                  {/* Guide bar */}
                  <mesh
                    position={[0, -0.02, 0.18 + chainsawBarLen * 0.5]}
                    castShadow
                    material={mats.axeSteel}
                  >
                    <boxGeometry args={[0.035, 0.11, chainsawBarLen]} />
                  </mesh>
                  {/* Dark serrated chain border */}
                  <mesh
                    position={[0, -0.02, 0.18 + chainsawBarLen * 0.5]}
                    material={mats.chainDark}
                  >
                    <boxGeometry args={[0.025, 0.135, chainsawBarLen + 0.04]} />
                  </mesh>
                  {toolTier === 5 && (
                    <mesh position={[0, 0.13, 0.12]} material={mats.beltBuckle}>
                      <boxGeometry args={[0.14, 0.06, 0.18]} />
                    </mesh>
                  )}
                </group>
              )}
            </group>
          </group>
        </group>

        {/* Physical Stacked Logs on Player's Shoulders (InstancedMesh up to 40 logs) */}
        <instancedMesh
          ref={shoulderLogsRef}
          args={[assets.logGeometry, assets.stumpAndLogMaterial, MAX_SHOULDER_VISUAL]}
          castShadow
          receiveShadow
        />
      </group>

      {/* 1st-Person Viewmodel (Evolved Axe or Chainsaw) */}
      <group ref={fpToolGroupRef} visible={false}>
        <group ref={fpToolSwingRef}>
          {!isChainsaw ? (
            <>
              <mesh
                position={[0, 0.08, 0]}
                material={toolTier === 2 ? mats.axeHandleDark : mats.axeHandle}
              >
                <cylinderGeometry args={[0.02, 0.026, 0.64, 8]} />
              </mesh>
              <mesh position={[0, -0.14, 0]} material={mats.axeGrip}>
                <cylinderGeometry args={[0.028, 0.029, 0.18, 8]} />
              </mesh>
              {toolTier === 2 && (
                <mesh position={[0, 0.26, 0]} material={mats.beltBuckle}>
                  <cylinderGeometry args={[0.028, 0.028, 0.06, 8]} />
                </mesh>
              )}
              <mesh position={[0, 0.35, 0.015]} material={mats.axePoll}>
                <boxGeometry args={[0.052, 0.11, 0.11]} />
              </mesh>
              <mesh position={[0, 0.35, -0.095]} material={mats.axeSteel}>
                <boxGeometry
                  args={[0.026, toolTier === 2 ? 0.2 : 0.165, toolTier === 2 ? 0.17 : 0.14]}
                />
              </mesh>
              <mesh position={[0, 0.35, toolTier === 2 ? -0.19 : -0.17]} material={mats.axeEdge}>
                <boxGeometry args={[0.011, toolTier === 2 ? 0.21 : 0.18, 0.026]} />
              </mesh>
            </>
          ) : (
            <group position={[0, 0.02, 0.05]}>
              <mesh position={[0, 0, 0.08]} material={chainsawBodyMat}>
                <boxGeometry args={[0.17, 0.17, 0.28]} />
              </mesh>
              <mesh position={[0, 0.11, 0.06]} material={mats.axeGrip}>
                <boxGeometry args={[0.19, 0.036, 0.18]} />
              </mesh>
              <mesh
                position={[0, -0.01, -0.06 - chainsawBarLen * 0.42]}
                material={mats.axeSteel}
              >
                <boxGeometry args={[0.024, 0.085, chainsawBarLen * 0.85]} />
              </mesh>
              <mesh
                position={[0, -0.01, -0.06 - chainsawBarLen * 0.42]}
                material={mats.chainDark}
              >
                <boxGeometry args={[0.018, 0.105, chainsawBarLen * 0.85 + 0.03]} />
              </mesh>
              {toolTier === 5 && (
                <mesh position={[0, 0.09, -0.01]} material={mats.beltBuckle}>
                  <boxGeometry args={[0.1, 0.04, 0.12]} />
                </mesh>
              )}
            </group>
          )}
        </group>
      </group>
    </>
  );
}
