import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getTreeAssets } from '../assets/treeGeometries';
import {
  AXE_DAMAGE,
  CHOP_COOLDOWN,
  CHOP_RANGE,
  DROPOFF_CENTER_X,
  DROPOFF_CENTER_Z,
  DROPOFF_HALF_D,
  DROPOFF_HALF_W,
  HALF_WORLD,
  SAWMILL_INTAKE_POS,
  SPECIES_CONFIG,
  TreeSpecies,
} from '../config/constants';
import { damageTree, getForestData, queryTreesInRadius } from '../engine/forestData';
import { getTerrainHeight } from '../engine/terrainMath';
import { MAX_GROUND_LOGS, spawnFlyingLog, worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';
import { LOG_SCALES, LOG_TINTS } from './FallingAndLogs';

const MAX_SHOULDER_VISUAL = 24;
const WALK_SPEED = 6.8;
const SPRINT_SPEED = 11.4;
const JUMP_VELOCITY = 8.4;
const GRAVITY = 23.0;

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

  // Scene graph refs (mutated in useFrame, zero useState)
  const playerGroupRef = useRef<THREE.Group>(null);
  const bodyMeshGroupRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const shoulderLogsRef = useRef<THREE.InstancedMesh>(null);
  const fpAxeGroupRef = useRef<THREE.Group>(null);
  const fpAxeSwingRef = useRef<THREE.Group>(null);

  // Input & physics state refs
  const keysRef = useRef<Set<string>>(new Set());
  const mouseDownLeftRef = useRef(false);
  const mouseDownRightRef = useRef(false);

  const camYawRef = useRef(0); // camera behind player looking toward -Z (sawmill)
  const camPitchRef = useRef(0.32); // 3rd person default downward pitch
  const camDistRef = useRef(10.5);
  const velYRef = useRef(0);
  const groundedRef = useRef(true);
  const walkPhaseRef = useRef(0);
  const chopCooldownRef = useRef(0);
  const swingAnimRef = useRef(0); // 1 -> 0
  const offloadTimerRef = useRef(0);
  const lastTargetKeyRef = useRef<string>('');

  // Shared matte PBR materials for the stylized lumberjack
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
        color: '#dce5ef',
        roughness: 0.28,
        metalness: 0.86,
        envMapIntensity: 0.45,
      }),
    }),
    []
  );

  // Initialize shoulder InstancedMesh slots to 0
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

  // Keyboard, mouse, wheel, pointer lock, and blur safety handlers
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
      if (useGameStore.getState().settingsOpen) {
        if (e.code === 'Escape') {
          useGameStore.getState().setSettingsOpen(false);
        }
        return;
      }

      if (e.code === 'KeyV' && !e.repeat) {
        const nextMode = useGameStore.getState().cameraMode === 'third' ? 'first' : 'third';
        clearInputs();
        useGameStore.getState().setCameraMode(nextMode);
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
        tryManualPickup();
      }

      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (useGameStore.getState().settingsOpen) return;
      if (e.target !== canvas) return;

      const mode = useGameStore.getState().cameraMode;
      if (mode === 'first' && document.pointerLockElement !== canvas) {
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
      if (useGameStore.getState().settingsOpen) return;
      const mode = useGameStore.getState().cameraMode;

      if (mode === 'first') {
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
      if (useGameStore.getState().settingsOpen) return;
      if (useGameStore.getState().cameraMode !== 'third') return;
      camDistRef.current = Math.max(5.5, Math.min(22.0, camDistRef.current + e.deltaY * 0.008));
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

    const onBlur = () => {
      clearInputs();
    };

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

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    const keys = keysRef.current;

    // Clear keys if settings modal is open
    if (store.settingsOpen) {
      keys.clear();
      mouseDownLeftRef.current = false;
      mouseDownRightRef.current = false;
    }

    const isFirstPerson = store.cameraMode === 'first';

    // 1. Q / E horizontal orbit in 3rd person
    if (!isFirstPerson) {
      if (keys.has('KeyQ')) camYawRef.current += dt * 1.9;
      if (keys.has('KeyE')) camYawRef.current -= dt * 1.9;
    }

    // 2. Movement input relative to camera yaw
    let moveForward = 0;
    let moveRight = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveRight += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveRight -= 1;

    const inputLen = Math.hypot(moveForward, moveRight);
    const sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const targetSpeed = inputLen > 0 ? (sprinting ? SPRINT_SPEED : WALK_SPEED) : 0;

    if (inputLen > 0) {
      const nf = moveForward / inputLen;
      const nr = moveRight / inputLen;
      const sinY = Math.sin(camYawRef.current);
      const cosY = Math.cos(camYawRef.current);
      // Forward vector from camera is (-sinY, -cosY); Right vector is (cosY, -sinY)
      const dirX = -sinY * nf + cosY * nr;
      const dirZ = -cosY * nf - sinY * nr;

      worldSim.playerPos.x += dirX * targetSpeed * dt;
      worldSim.playerPos.z += dirZ * targetSpeed * dt;

      const desiredYaw = Math.atan2(dirX, dirZ);
      worldSim.playerYaw += normalizeAngleDiff(desiredYaw, worldSim.playerYaw) * Math.min(1, dt * 12);
    } else if (isFirstPerson) {
      // In 1st person, align player facing with camera look direction
      worldSim.playerYaw = camYawRef.current + Math.PI;
    }

    worldSim.playerSpeed = targetSpeed;

    // Clamp to playable 500x500m map bounds
    const bound = HALF_WORLD - 4.0;
    worldSim.playerPos.x = Math.max(-bound, Math.min(bound, worldSim.playerPos.x));
    worldSim.playerPos.z = Math.max(-bound, Math.min(bound, worldSim.playerPos.z));

    // Soft collision with Sawmill shed AABB (x: [-9.8, 0.8], z: [-7.7, -0.3])
    const px = worldSim.playerPos.x;
    const pz = worldSim.playerPos.z;
    const shedMinX = -10.1;
    const shedMaxX = 1.1;
    const shedMinZ = -7.9;
    const shedMaxZ = -0.2;
    if (px > shedMinX && px < shedMaxX && pz > shedMinZ && pz < shedMaxZ) {
      const dLeft = Math.abs(px - shedMinX);
      const dRight = Math.abs(shedMaxX - px);
      const dTop = Math.abs(pz - shedMinZ);
      const dBot = Math.abs(shedMaxZ - pz);
      const m = Math.min(dLeft, dRight, dTop, dBot);
      if (m === dLeft) worldSim.playerPos.x = shedMinX;
      else if (m === dRight) worldSim.playerPos.x = shedMaxX;
      else if (m === dTop) worldSim.playerPos.z = shedMinZ;
      else worldSim.playerPos.z = shedMaxZ;
    }

    // Soft collision push-out against nearby standing tree trunks via Spatial Hash Grid
    const nearCount = queryTreesInRadius(forest, worldSim.playerPos.x, worldSim.playerPos.z, CHOP_RANGE, _nearbyBuf);
    for (let i = 0; i < nearCount; i++) {
      const idx = _nearbyBuf[i];
      const sp = forest.species[idx] as TreeSpecies;
      const minDist = SPECIES_CONFIG[sp].trunkRadius * forest.scale[idx] + 0.55;
      const dx = worldSim.playerPos.x - forest.posX[idx];
      const dz = worldSim.playerPos.z - forest.posZ[idx];
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = minDist - dist;
        worldSim.playerPos.x += (dx / dist) * push;
        worldSim.playerPos.z += (dz / dist) * push;
      }
    }

    // 3. Jump & terrain height anchoring
    if (keys.has('Space') && groundedRef.current) {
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

    // 4. Tree targeting within CHOP_RANGE (~4.6m)
    let bestIdx = -1;
    let bestScore = Infinity;
    const lookX = isFirstPerson ? -Math.sin(camYawRef.current) : Math.sin(worldSim.playerYaw);
    const lookZ = isFirstPerson ? -Math.cos(camYawRef.current) : Math.cos(worldSim.playerYaw);

    for (let i = 0; i < nearCount; i++) {
      const idx = _nearbyBuf[i];
      const dx = forest.posX[idx] - worldSim.playerPos.x;
      const dz = forest.posZ[idx] - worldSim.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > CHOP_RANGE) continue;

      const dot = dist > 0.001 ? (dx / dist) * lookX + (dz / dist) * lookZ : 1;
      if (isFirstPerson && dot < 0.45) continue;

      // Prefer trees directly in front of player/aim, weighted by distance
      const score = dist - dot * 1.6;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }

    // Update targetTree HUD tooltip only when target ID or integer HP changes
    const targetKey =
      bestIdx >= 0 ? `${bestIdx}:${Math.ceil(forest.hp[bestIdx])}` : '';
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

    // 5. Chopping action (Left Mouse Button or F key)
    chopCooldownRef.current = Math.max(0, chopCooldownRef.current - dt);
    swingAnimRef.current = Math.max(0, swingAnimRef.current - dt * 3.4);

    const wantsChop = (mouseDownLeftRef.current || keys.has('KeyF')) && !store.settingsOpen;
    if (wantsChop && chopCooldownRef.current <= 0) {
      chopCooldownRef.current = CHOP_COOLDOWN;
      swingAnimRef.current = 1.0;

      if (bestIdx >= 0) {
        const dx = forest.posX[bestIdx] - worldSim.playerPos.x;
        const dz = forest.posZ[bestIdx] - worldSim.playerPos.z;
        // Face the tree in 3rd person when chopping
        if (!isFirstPerson) {
          worldSim.playerYaw = Math.atan2(dx, dz);
        }
        const res = damageTree(forest, bestIdx, AXE_DAMAGE, dx, dz);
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

    // 6. Sawmill Drop-Off Zone unloading (Piazzola Scarico Legna)
    const inDropoff =
      Math.abs(worldSim.playerPos.x - DROPOFF_CENTER_X) <= DROPOFF_HALF_W &&
      Math.abs(worldSim.playerPos.z - DROPOFF_CENTER_Z) <= DROPOFF_HALF_D;
    worldSim.inDropoffZone = inDropoff;

    if (inDropoff && store.carriedLogs.length > 0) {
      offloadTimerRef.current -= dt;
      if (offloadTimerRef.current <= 0) {
        offloadTimerRef.current = 0.14;
        const logIndex = store.carriedLogs.length - 1;
        const popped = store.popCarriedLog();
        if (popped !== null) {
          const backX = -Math.sin(worldSim.playerYaw) * 0.4;
          const backZ = -Math.cos(worldSim.playerYaw) * 0.4;
          spawnFlyingLog(
            popped,
            worldSim.playerPos.x + backX,
            worldSim.playerPos.y + 1.55 + logIndex * 0.34,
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

    // 7. Update 3D character transform, limb animation & shoulder log stack
    const playerGroup = playerGroupRef.current;
    if (playerGroup) {
      playerGroup.position.copy(worldSim.playerPos);
      playerGroup.rotation.y = worldSim.playerYaw;
    }

    if (bodyMeshGroupRef.current) {
      bodyMeshGroupRef.current.visible = !isFirstPerson;
    }

    if (targetSpeed > 0.1 && groundedRef.current) {
      walkPhaseRef.current += dt * (sprinting ? 13.5 : 9.2);
    } else {
      walkPhaseRef.current *= Math.max(0, 1 - dt * 10);
    }

    const stride = targetSpeed > 0.1 && groundedRef.current ? Math.sin(walkPhaseRef.current) : 0;
    const legAmp = sprinting ? 0.72 : 0.48;
    const swingWave = Math.sin(swingAnimRef.current * Math.PI);

    if (leftLegRef.current) leftLegRef.current.rotation.x = stride * legAmp;
    if (rightLegRef.current) rightLegRef.current.rotation.x = -stride * legAmp;
    if (leftArmRef.current) leftArmRef.current.rotation.x = -stride * legAmp * 0.8;
    if (rightArmRef.current) {
      rightArmRef.current.rotation.x =
        swingAnimRef.current > 0
          ? -1.55 * swingWave + 0.35
          : stride * legAmp * 0.65 - 0.15;
    }

    // Update stacked logs on the player's shoulders (InstancedMesh)
    const stackMesh = shoulderLogsRef.current;
    if (stackMesh) {
      const carried = useGameStore.getState().carriedLogs;
      const swayZ = stride * 0.045;
      const swayX = Math.abs(stride) * 0.03;

      for (let i = 0; i < MAX_SHOULDER_VISUAL; i++) {
        if (i < carried.length && !isFirstPerson) {
          const sp = carried[i];
          const [sx, sy, sz] = LOG_SCALES[sp];
          const heightOffset = 1.48 + i * 0.34;
          const swayFactor = 1 + i * 0.22;

          _pos.set(swayZ * swayFactor, heightOffset, -0.36 - i * 0.03);
          _euler.set(0.1 + swayX * swayFactor, 0, swayZ * swayFactor * 1.4);
          _quat.setFromEuler(_euler);
          _scale.set(sx * 0.78, sy * 0.78, sz * 0.78);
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

    // 8. Update Camera (3rd Person smooth orbit vs 1st Person eye-level + viewmodel axe)
    if (isFirstPerson) {
      const eyeY = worldSim.playerPos.y + 1.66 + Math.abs(stride) * 0.045;
      camera.position.set(worldSim.playerPos.x, eyeY, worldSim.playerPos.z);
      _euler.set(camPitchRef.current, camYawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);

      if (fpAxeGroupRef.current) {
        fpAxeGroupRef.current.visible = true;
        _camForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
        _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);

        const bobX = stride * 0.02;
        const bobY = Math.abs(stride) * 0.022;
        fpAxeGroupRef.current.position
          .copy(camera.position)
          .addScaledVector(_camForward, 0.72)
          .addScaledVector(_camRight, 0.34 + bobX)
          .addScaledVector(_camUp, -0.28 - bobY);
        fpAxeGroupRef.current.quaternion.copy(camera.quaternion);

        if (fpAxeSwingRef.current) {
          fpAxeSwingRef.current.rotation.set(
            -0.25 - swingWave * 1.15,
            0.25 - swingWave * 0.35,
            0.12 + swingWave * 0.45
          );
        }
      }
    } else {
      if (fpAxeGroupRef.current) {
        fpAxeGroupRef.current.visible = false;
      }

      const dist = camDistRef.current;
      const pitch = camPitchRef.current;
      const yaw = camYawRef.current;

      const horizDist = Math.cos(pitch) * dist;
      const camX = worldSim.playerPos.x + Math.sin(yaw) * horizDist;
      const camZ = worldSim.playerPos.z + Math.cos(yaw) * horizDist;
      let camY = worldSim.playerPos.y + 1.85 + Math.sin(pitch) * dist;

      // Prevent camera from clipping below terrain surface
      const camFloorY = getTerrainHeight(camX, camZ) + 1.25;
      if (camY < camFloorY) camY = camFloorY;

      // Smooth follow
      const lerpFactor = Math.min(1, dt * 14);
      camera.position.x += (camX - camera.position.x) * lerpFactor;
      camera.position.y += (camY - camera.position.y) * lerpFactor;
      camera.position.z += (camZ - camera.position.z) * lerpFactor;

      // Keep torso + shoulder log stack framed clearly
      _lookTarget.set(
        worldSim.playerPos.x,
        worldSim.playerPos.y + 1.75,
        worldSim.playerPos.z
      );
      camera.lookAt(_lookTarget);
    }
  });

  return (
    <>
      {/* 3rd-Person Playable Lumberjack + Shoulder Log Stack */}
      <group ref={playerGroupRef} name="player-character">
        <group ref={bodyMeshGroupRef}>
          {/* Torso (Matte Flannel Lumberjack Jacket with shoulder yoke & collar) */}
          <mesh position={[0, 1.18, 0]} castShadow receiveShadow material={mats.flannelRed}>
            <boxGeometry args={[0.56, 0.68, 0.3]} />
          </mesh>
          {/* Upper shoulder yoke (distinct depth, zero z-fighting) */}
          <mesh position={[0, 1.44, 0]} castShadow material={mats.flannelYoke}>
            <boxGeometry args={[0.59, 0.16, 0.32]} />
          </mesh>
          {/* Collar & neck */}
          <mesh position={[0, 1.54, 0]} material={mats.skin}>
            <cylinderGeometry args={[0.09, 0.1, 0.12, 8]} />
          </mesh>
          {/* Belt & brass buckle */}
          <mesh position={[0, 0.84, 0]} castShadow material={mats.flannelDark}>
            <boxGeometry args={[0.58, 0.09, 0.32]} />
          </mesh>
          <mesh position={[0, 0.84, 0.165]} material={mats.beltBuckle}>
            <boxGeometry args={[0.1, 0.075, 0.02]} />
          </mesh>
          {/* Pelvis / hip connector */}
          <mesh position={[0, 0.74, 0]} castShadow material={mats.jeans}>
            <boxGeometry args={[0.52, 0.14, 0.28]} />
          </mesh>

          {/* Head (clean proportions, beard & eyes — zero overlap with beanie!) */}
          <group position={[0, 1.72, 0]}>
            <mesh castShadow receiveShadow material={mats.skin}>
              <boxGeometry args={[0.34, 0.32, 0.34]} />
            </mesh>
            {/* Lumberjack beard along lower front jaw */}
            <mesh position={[0, -0.09, 0.175]} material={mats.beard}>
              <boxGeometry args={[0.3, 0.14, 0.03]} />
            </mesh>
            {/* Eyes */}
            <mesh position={[-0.075, 0.03, 0.172]} material={mats.flannelDark}>
              <boxGeometry args={[0.045, 0.045, 0.015]} />
            </mesh>
            <mesh position={[0.075, 0.03, 0.172]} material={mats.flannelDark}>
              <boxGeometry args={[0.045, 0.045, 0.015]} />
            </mesh>
            {/* Clean Knitted Forestry Beanie seated above top of head (y = +0.16 to +0.34) */}
            <mesh position={[0, 0.185, 0]} castShadow material={mats.beanieRim}>
              <boxGeometry args={[0.37, 0.07, 0.37]} />
            </mesh>
            <mesh position={[0, 0.265, -0.01]} castShadow material={mats.beanie}>
              <boxGeometry args={[0.33, 0.11, 0.33]} />
            </mesh>
          </group>

          {/* Left Leg & Cuffed Forestry Boot */}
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

          {/* Right Leg & Cuffed Forestry Boot */}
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

          {/* Right Arm + Detailed Lumberjack Axe */}
          <group ref={rightArmRef} position={[0.37, 1.42, 0]}>
            <mesh position={[0, -0.25, 0]} castShadow material={mats.flannelRed}>
              <boxGeometry args={[0.17, 0.5, 0.17]} />
            </mesh>
            <mesh position={[0, -0.54, 0]} castShadow material={mats.skin}>
              <boxGeometry args={[0.14, 0.13, 0.14]} />
            </mesh>
            {/* Crafted Lumberjack Axe */}
            <group position={[0, -0.54, 0.16]} rotation={[Math.PI * 0.42, 0, 0]}>
              {/* Hickory handle */}
              <mesh position={[0, 0.34, 0]} castShadow material={mats.axeHandle}>
                <cylinderGeometry args={[0.028, 0.036, 0.94, 8]} />
              </mesh>
              {/* Dark grip wrap */}
              <mesh position={[0, -0.02, 0]} material={mats.axeGrip}>
                <cylinderGeometry args={[0.039, 0.041, 0.24, 8]} />
              </mesh>
              {/* Forged iron collar / poll */}
              <mesh position={[0, 0.72, -0.02]} castShadow material={mats.axePoll}>
                <boxGeometry args={[0.075, 0.15, 0.16]} />
              </mesh>
              {/* Sharp steel cutting blade */}
              <mesh position={[0, 0.72, 0.14]} castShadow material={mats.axeSteel}>
                <boxGeometry args={[0.036, 0.23, 0.2]} />
              </mesh>
            </group>
          </group>
        </group>

        {/* Physical Stacked Logs on Player's Shoulders (InstancedMesh) */}
        <instancedMesh
          ref={shoulderLogsRef}
          args={[assets.logGeometry, assets.stumpAndLogMaterial, MAX_SHOULDER_VISUAL]}
          castShadow
          receiveShadow
        />
      </group>

      {/* 1st-Person Viewmodel Axe (visible only in 1st person) */}
      <group ref={fpAxeGroupRef} visible={false}>
        <group ref={fpAxeSwingRef}>
          <mesh position={[0, 0.08, 0]} material={mats.axeHandle}>
            <cylinderGeometry args={[0.02, 0.026, 0.64, 8]} />
          </mesh>
          <mesh position={[0, -0.14, 0]} material={mats.axeGrip}>
            <cylinderGeometry args={[0.028, 0.029, 0.18, 8]} />
          </mesh>
          <mesh position={[0, 0.35, 0.015]} material={mats.axePoll}>
            <boxGeometry args={[0.052, 0.11, 0.11]} />
          </mesh>
          <mesh position={[0, 0.35, -0.1]} material={mats.axeSteel}>
            <boxGeometry args={[0.024, 0.17, 0.15]} />
          </mesh>
        </group>
      </group>
    </>
  );
}
