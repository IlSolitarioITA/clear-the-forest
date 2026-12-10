import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AxeModel, ChainsawModel } from '../assets/toolAndMachineMeshes';
import { getTreeAssets, LOG_SCALES, LOG_TINTS } from '../assets/treeGeometries';
import {
  DROPOFF_CENTER_X,
  DROPOFF_CENTER_Z,
  DROPOFF_HALF_D,
  DROPOFF_HALF_W,
  SAWMILL_INTAKE_POS,
  TreeSpecies,
  TreeState,
} from '../config/constants';
import {
  computeEffectiveCutDamage,
  getSpeedMultiplier,
  getToolSpec,
} from '../config/upgrades';
import { audioEngine } from '../engine/audioEngine';
import { resolvePlayerCollisions } from '../engine/collisionSystem';
import {
  damageTree,
  getForestData,
  queryChoppableTargetsInRadius,
} from '../engine/forestData';
import { getTerrainHeight } from '../engine/terrainMath';
import { MAX_GROUND_LOGS, spawnFlyingLog, worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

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
  const lastNearHarvesterRef = useRef(false);
  const lastNearTruckRef = useRef(false);
  const toolHeatRef = useRef(0);
  const toolOverheatedRef = useRef(false);
  const lastSyncedHeatRef = useRef(-1);
  const lastSyncedOverheatRef = useRef(false);
  const axeStaminaRef = useRef(1);
  const axeExhaustedRef = useRef(false);
  const lastSyncedStaminaRef = useRef(-1);
  const lastSyncedExhaustedRef = useRef(false);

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
      jeansPatch: new THREE.MeshStandardMaterial({
        color: '#223854',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.16,
      }),
      workGlove: new THREE.MeshStandardMaterial({
        color: '#8c6239',
        roughness: 0.92,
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
      audioEngine.unlock();
      const state = useGameStore.getState();

      if (e.code === 'KeyM' && !e.repeat && !state.settingsOpen && !state.upgradeModalOpen && !state.legalModalOpen) {
        state.toggleMinimapExpanded();
        return;
      }

      if (e.code === 'KeyN' && !e.repeat) {
        state.toggleAudioMuted();
        return;
      }

      if (e.code === 'Escape') {
        if (state.settingsOpen) {
          clearInputs();
          state.setSettingsOpen(false);
        } else if (state.upgradeModalOpen) {
          clearInputs();
          state.setUpgradeModalOpen(false);
        } else if (state.legalModalOpen) {
          clearInputs();
          state.setLegalModalOpen(false);
        }
        return;
      }

      if (e.code === 'KeyU' && !e.repeat) {
        clearInputs();
        state.setUpgradeModalOpen(!state.upgradeModalOpen);
        return;
      }

      if (
        state.settingsOpen ||
        state.upgradeModalOpen ||
        state.legalModalOpen ||
        state.inHarvester ||
        state.inTruck
      ) {
        return;
      }

      if (e.code === 'KeyF' && !e.repeat && state.nearHarvester && state.harvesterLevel > 0) {
        clearInputs();
        state.setInHarvester(true);
        return;
      }

      if (e.code === 'KeyF' && !e.repeat && state.nearTruck && state.truckLevel > 0) {
        clearInputs();
        state.setInTruck(true);
        return;
      }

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
      audioEngine.unlock();
      const state = useGameStore.getState();
      if (
        state.settingsOpen ||
        state.upgradeModalOpen ||
        state.legalModalOpen ||
        state.inHarvester ||
        state.inTruck
      ) {
        return;
      }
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
      if (state.settingsOpen || state.upgradeModalOpen || state.legalModalOpen) return;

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
      if (state.settingsOpen || state.upgradeModalOpen || state.legalModalOpen) return;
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
    const modalOpen = store.settingsOpen || store.upgradeModalOpen || store.legalModalOpen;

    // If driving Harvester or Truck, hide on-foot character & let vehicle control camera/movement
    if (store.inHarvester || store.inTruck) {
      keys.clear();
      mouseDownLeftRef.current = false;
      mouseDownRightRef.current = false;
      audioEngine.updateChainsawAudio(false, false, false, false, 1);
      if (bodyMeshGroupRef.current) bodyMeshGroupRef.current.visible = false;
      if (fpToolGroupRef.current) fpToolGroupRef.current.visible = false;
      if (shoulderLogsRef.current) shoulderLogsRef.current.visible = false;
      return;
    }
    if (shoulderLogsRef.current) shoulderLogsRef.current.visible = true;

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

    // Trigger ironic meme toast if player hits the outer map boundary (±246m)
    if (Math.abs(worldSim.playerPos.x) >= 245.5 || Math.abs(worldSim.playerPos.z) >= 245.5) {
      store.triggerEdgeMeme();
    }

    // Upgrade Kiosk proximity check (updates Zustand only on boolean flip)
    const kioskDistSq =
      (worldSim.playerPos.x - KIOSK_X) ** 2 + (worldSim.playerPos.z - KIOSK_Z) ** 2;
    const nearKiosk = kioskDistSq <= KIOSK_INTERACT_RADIUS * KIOSK_INTERACT_RADIUS;
    if (nearKiosk !== lastNearKioskRef.current) {
      lastNearKioskRef.current = nearKiosk;
      store.setNearUpgradeKiosk(nearKiosk);
    }

    // Parked Harvester proximity check
    const harvDistSq = worldSim.harvesterSpawned
      ? (worldSim.playerPos.x - worldSim.harvesterPos.x) ** 2 +
        (worldSim.playerPos.z - worldSim.harvesterPos.z) ** 2
      : Infinity;
    const nearHarv = harvDistSq <= 5.4 * 5.4;
    if (nearHarv !== lastNearHarvesterRef.current) {
      lastNearHarvesterRef.current = nearHarv;
      store.setNearHarvester(nearHarv);
    }

    // Parked Truck proximity check
    const truckDistSq = worldSim.truckSpawned
      ? (worldSim.playerPos.x - worldSim.truckPos.x) ** 2 +
        (worldSim.playerPos.z - worldSim.truckPos.z) ** 2
      : Infinity;
    const nearTruckNow = truckDistSq <= 5.4 * 5.4;
    if (nearTruckNow !== lastNearTruckRef.current) {
      lastNearTruckRef.current = nearTruckNow;
      store.setNearTruck(nearTruckNow);
    }

    // Query nearby choppable targets (Alive trees + Stumps in Disboscamento Totale mode)
    const includeStumps = store.gameMode === 'total';
    const nearCount = queryChoppableTargetsInRadius(
      forest,
      worldSim.playerPos.x,
      worldSim.playerPos.z,
      tool.range,
      includeStumps,
      _nearbyBuf
    );

    // 3. Jump & terrain height anchoring + jump/land audio
    if (keys.has('Space') && groundedRef.current && !modalOpen) {
      velYRef.current = JUMP_VELOCITY;
      groundedRef.current = false;
      audioEngine.playJump();
    }

    const wasGrounded = groundedRef.current;
    velYRef.current -= GRAVITY * dt;
    worldSim.playerPos.y += velYRef.current * dt;

    const groundY = getTerrainHeight(worldSim.playerPos.x, worldSim.playerPos.z);
    if (worldSim.playerPos.y <= groundY) {
      worldSim.playerPos.y = groundY;
      if (!wasGrounded && velYRef.current < -3.5) {
        audioEngine.playLand();
      }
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

    const bestIsStump = bestIdx >= 0 && forest.state[bestIdx] === TreeState.Stump;
    const targetKey =
      bestIdx >= 0 ? `${bestIdx}:${bestIsStump ? 's' : 't'}:${Math.ceil(forest.hp[bestIdx])}` : '';
    if (targetKey !== lastTargetKeyRef.current) {
      lastTargetKeyRef.current = targetKey;
      if (bestIdx >= 0) {
        store.setTargetTree({
          treeIdx: bestIdx,
          species: forest.species[bestIdx] as TreeSpecies,
          hp: Math.ceil(forest.hp[bestIdx]),
          maxHp: Math.ceil(forest.maxHp[bestIdx]),
          isStump: bestIsStump,
        });
      } else {
        store.setTargetTree(null);
      }
    }

    // 5. Chopping / Chainsawing with Axe Stamina (no spam!) & Chainsaw Overheat
    chopCooldownRef.current = Math.max(0, chopCooldownRef.current - dt);
    const swingDecay = tool.isChainsaw ? 3.4 : 1.0 / Math.max(0.35, tool.cooldown * 0.92);
    swingAnimRef.current = Math.max(0, swingAnimRef.current - dt * swingDecay);

    const wantsChop = (mouseDownLeftRef.current || keys.has('KeyF')) && !modalOpen;

    // Passive thermal cooling for chainsaws vs arm stamina recovery for axes
    if (tool.isChainsaw) {
      const coolingMult = toolOverheatedRef.current ? 0.85 : wantsChop ? 0.18 : 1.0;
      toolHeatRef.current = Math.max(0, toolHeatRef.current - tool.coolRate * coolingMult * dt);
      if (toolOverheatedRef.current && toolHeatRef.current <= 0.35) {
        toolOverheatedRef.current = false;
      }
      axeStaminaRef.current = 1;
      axeExhaustedRef.current = false;
    } else {
      toolHeatRef.current = 0;
      toolOverheatedRef.current = false;
      // Stamina recovers faster when resting between swings
      const recMult = swingAnimRef.current > 0.15 ? 0.28 : 1.0;
      axeStaminaRef.current = Math.min(1, axeStaminaRef.current + tool.staminaRecovery * recMult * dt);
      if (axeExhaustedRef.current && axeStaminaRef.current >= 0.3) {
        axeExhaustedRef.current = false;
      }
    }

    // Continuous 2-stroke chainsaw audio modulation (idle / rev / loaded / overheated)
    audioEngine.updateChainsawAudio(
      tool.isChainsaw && !modalOpen,
      wantsChop && !toolOverheatedRef.current,
      wantsChop && bestIdx >= 0 && !toolOverheatedRef.current,
      toolOverheatedRef.current,
      tool.tier
    );

    const blockedByFatigue = tool.isChainsaw ? toolOverheatedRef.current : axeExhaustedRef.current;

    if (wantsChop && chopCooldownRef.current <= 0 && !blockedByFatigue) {
      if (bestIdx >= 0) {
        const sp = forest.species[bestIdx] as TreeSpecies;
        const {
          damage: effDmg,
          resistanceRatio,
          cooldownMult,
        } = computeEffectiveCutDamage(tool, sp, toolHeatRef.current, axeStaminaRef.current);

        chopCooldownRef.current = tool.cooldown * cooldownMult;
        swingAnimRef.current = 1.0;

        if (tool.isChainsaw) {
          audioEngine.playChainsawCut(tool.tier);
          const heatGain = tool.heatPerCut * Math.max(0.85, Math.min(1.65, resistanceRatio));
          toolHeatRef.current = Math.min(1, toolHeatRef.current + heatGain);
          if (toolHeatRef.current >= 1) {
            toolOverheatedRef.current = true;
            audioEngine.playOverheatHiss();
            audioEngine.playWarningBeep();
          }
        } else {
          audioEngine.playAxeChop();
          const staminaDrain = tool.staminaPerSwing * Math.max(0.95, Math.min(1.45, resistanceRatio));
          axeStaminaRef.current = Math.max(0, axeStaminaRef.current - staminaDrain);
          if (axeStaminaRef.current <= 0.01) {
            axeExhaustedRef.current = true;
            audioEngine.playWarningBeep();
          }
        }

        const dx = forest.posX[bestIdx] - worldSim.playerPos.x;
        const dz = forest.posZ[bestIdx] - worldSim.playerPos.z;
        if (!isFirstPerson) {
          worldSim.playerYaw = Math.atan2(dx, dz);
        }
        const res = damageTree(forest, bestIdx, effDmg, dx, dz);
        if (res) {
          if (res.felled || res.stumpCleared) {
            lastTargetKeyRef.current = '';
            store.setTargetTree(null);
          } else {
            lastTargetKeyRef.current = `${bestIdx}:${res.isStump ? 's' : 't'}:${Math.ceil(res.hp)}`;
            store.setTargetTree({
              treeIdx: bestIdx,
              species: res.species,
              hp: Math.ceil(res.hp),
              maxHp: Math.ceil(res.maxHp),
              isStump: res.isStump,
            });
          }
        }
      } else {
        // Air swing still respects full swing cooldown
        chopCooldownRef.current = tool.cooldown;
        swingAnimRef.current = 1.0;
      }
    }

    // Quantized heat & stamina sync to HUD (zero per-frame React re-renders)
    const quantizedHeat = Math.round(toolHeatRef.current * 20) / 20;
    if (
      quantizedHeat !== lastSyncedHeatRef.current ||
      toolOverheatedRef.current !== lastSyncedOverheatRef.current
    ) {
      lastSyncedHeatRef.current = quantizedHeat;
      lastSyncedOverheatRef.current = toolOverheatedRef.current;
      store.setToolHeatState(quantizedHeat, toolOverheatedRef.current);
    }

    const quantizedStamina = Math.round(axeStaminaRef.current * 20) / 20;
    if (
      quantizedStamina !== lastSyncedStaminaRef.current ||
      axeExhaustedRef.current !== lastSyncedExhaustedRef.current
    ) {
      lastSyncedStaminaRef.current = quantizedStamina;
      lastSyncedExhaustedRef.current = axeExhaustedRef.current;
      store.setAxeStaminaState(quantizedStamina, axeExhaustedRef.current);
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

  return (
    <>
      {/* 3rd-Person Playable Lumberjack + Dynamic Shoulder Log Stack */}
      <group ref={playerGroupRef} name="player-character">
        <group ref={bodyMeshGroupRef}>
          {/* Tailored Flannel Work Jacket Torso */}
          <mesh position={[0, 1.18, 0]} castShadow receiveShadow material={mats.flannelRed}>
            <boxGeometry args={[0.54, 0.66, 0.29]} />
          </mesh>
          {/* Upper shoulder yoke */}
          <mesh position={[0, 1.44, 0]} castShadow material={mats.flannelYoke}>
            <boxGeometry args={[0.58, 0.14, 0.31]} />
          </mesh>
          {/* Turned-down shirt collar lapels */}
          <mesh position={[-0.1, 1.515, 0.06]} rotation={[0.18, 0, -0.22]} material={mats.flannelYoke}>
            <boxGeometry args={[0.14, 0.06, 0.18]} />
          </mesh>
          <mesh position={[0.1, 1.515, 0.06]} rotation={[0.18, 0, 0.22]} material={mats.flannelYoke}>
            <boxGeometry args={[0.14, 0.06, 0.18]} />
          </mesh>
          {/* Chest work pockets with flaps */}
          <mesh position={[-0.14, 1.24, 0.155]} material={mats.flannelYoke}>
            <boxGeometry args={[0.13, 0.14, 0.025]} />
          </mesh>
          <mesh position={[0.14, 1.24, 0.155]} material={mats.flannelYoke}>
            <boxGeometry args={[0.13, 0.14, 0.025]} />
          </mesh>
          {/* Center button placket */}
          <mesh position={[0, 1.18, 0.152]} material={mats.flannelDark}>
            <boxGeometry args={[0.04, 0.62, 0.014]} />
          </mesh>
          {/* Neck */}
          <mesh position={[0, 1.55, 0]} material={mats.skin}>
            <cylinderGeometry args={[0.085, 0.095, 0.12, 10]} />
          </mesh>
          {/* Leather work belt & brass buckle */}
          <mesh position={[0, 0.84, 0]} castShadow material={mats.boots}>
            <boxGeometry args={[0.57, 0.095, 0.315]} />
          </mesh>
          <mesh position={[0, 0.84, 0.165]} material={mats.beltBuckle}>
            <boxGeometry args={[0.11, 0.08, 0.025]} />
          </mesh>
          {/* Pelvis / hip connector */}
          <mesh position={[0, 0.74, 0]} castShadow material={mats.jeans}>
            <boxGeometry args={[0.51, 0.14, 0.275]} />
          </mesh>

          {/* Harmonious Head, Sculpted Beard, Brows & Cuffed Forestry Beanie */}
          <group position={[0, 1.72, 0]}>
            {/* Main head */}
            <mesh castShadow receiveShadow material={mats.skin}>
              <boxGeometry args={[0.32, 0.32, 0.31]} />
            </mesh>
            {/* Ears */}
            <mesh position={[-0.17, 0.0, -0.01]} material={mats.skin}>
              <boxGeometry args={[0.04, 0.09, 0.07]} />
            </mesh>
            <mesh position={[0.17, 0.0, -0.01]} material={mats.skin}>
              <boxGeometry args={[0.04, 0.09, 0.07]} />
            </mesh>
            {/* Nose */}
            <mesh position={[0, -0.005, 0.165]} material={mats.skin}>
              <boxGeometry args={[0.055, 0.065, 0.035]} />
            </mesh>
            {/* Sculpted lower beard + jaw wrap */}
            <mesh position={[0, -0.1, 0.158]} material={mats.beard}>
              <boxGeometry args={[0.28, 0.13, 0.045]} />
            </mesh>
            <mesh position={[0, -0.16, 0.05]} material={mats.beard}>
              <boxGeometry args={[0.28, 0.04, 0.22]} />
            </mesh>
            {/* Eyes & eyebrows */}
            <mesh position={[-0.075, 0.04, 0.158]} material={mats.flannelDark}>
              <boxGeometry args={[0.042, 0.042, 0.015]} />
            </mesh>
            <mesh position={[0.075, 0.04, 0.158]} material={mats.flannelDark}>
              <boxGeometry args={[0.042, 0.042, 0.015]} />
            </mesh>
            <mesh position={[-0.075, 0.082, 0.16]} material={mats.beard}>
              <boxGeometry args={[0.065, 0.022, 0.018]} />
            </mesh>
            <mesh position={[0.075, 0.082, 0.16]} material={mats.beard}>
              <boxGeometry args={[0.065, 0.022, 0.018]} />
            </mesh>

            {/* Well-Modeled Folded-Cuff Forestry Beanie (zero overlap with forehead) */}
            <mesh position={[0, 0.185, 0]} castShadow material={mats.beanieRim}>
              <boxGeometry args={[0.36, 0.075, 0.35]} />
            </mesh>
            <mesh position={[0, 0.265, -0.01]} castShadow material={mats.beanie}>
              <boxGeometry args={[0.31, 0.1, 0.3]} />
            </mesh>
            <mesh position={[0, 0.325, -0.02]} material={mats.beanieRim}>
              <sphereGeometry args={[0.052, 8, 8]} />
            </mesh>
          </group>

          {/* Left Leg (Work Trousers + Knee Patch + Contoured Leather Boot) */}
          <group ref={leftLegRef} position={[-0.14, 0.72, 0]}>
            <mesh position={[0, -0.26, 0]} castShadow receiveShadow material={mats.jeans}>
              <boxGeometry args={[0.205, 0.5, 0.225]} />
            </mesh>
            <mesh position={[0, -0.25, 0.116]} material={mats.jeansPatch}>
              <boxGeometry args={[0.15, 0.15, 0.015]} />
            </mesh>
            {/* Boot ankle cuff + vamp + rugged sole */}
            <mesh position={[0, -0.54, 0]} castShadow material={mats.boots}>
              <boxGeometry args={[0.215, 0.14, 0.24]} />
            </mesh>
            <mesh position={[0, -0.63, 0.045]} castShadow material={mats.boots}>
              <boxGeometry args={[0.21, 0.11, 0.31]} />
            </mesh>
            <mesh position={[0, -0.7, 0.045]} material={mats.bootSole}>
              <boxGeometry args={[0.225, 0.04, 0.33]} />
            </mesh>
          </group>

          {/* Right Leg (Work Trousers + Knee Patch + Contoured Leather Boot) */}
          <group ref={rightLegRef} position={[0.14, 0.72, 0]}>
            <mesh position={[0, -0.26, 0]} castShadow receiveShadow material={mats.jeans}>
              <boxGeometry args={[0.205, 0.5, 0.225]} />
            </mesh>
            <mesh position={[0, -0.25, 0.116]} material={mats.jeansPatch}>
              <boxGeometry args={[0.15, 0.15, 0.015]} />
            </mesh>
            <mesh position={[0, -0.54, 0]} castShadow material={mats.boots}>
              <boxGeometry args={[0.215, 0.14, 0.24]} />
            </mesh>
            <mesh position={[0, -0.63, 0.045]} castShadow material={mats.boots}>
              <boxGeometry args={[0.21, 0.11, 0.31]} />
            </mesh>
            <mesh position={[0, -0.7, 0.045]} material={mats.bootSole}>
              <boxGeometry args={[0.225, 0.04, 0.33]} />
            </mesh>
          </group>

          {/* Left Arm + Cuffed Sleeve + Leather Work Glove */}
          <group ref={leftArmRef} position={[-0.365, 1.42, 0]}>
            <mesh position={[0, -0.23, 0]} castShadow material={mats.flannelRed}>
              <boxGeometry args={[0.165, 0.46, 0.165]} />
            </mesh>
            <mesh position={[0, -0.46, 0]} material={mats.flannelYoke}>
              <boxGeometry args={[0.175, 0.06, 0.175]} />
            </mesh>
            <mesh position={[0, -0.54, 0]} castShadow material={mats.workGlove}>
              <boxGeometry args={[0.145, 0.13, 0.145]} />
            </mesh>
          </group>

          {/* Right Arm + Cuffed Sleeve + Leather Work Glove + Evolved Tool */}
          <group ref={rightArmRef} position={[0.365, 1.42, 0]}>
            <mesh position={[0, -0.23, 0]} castShadow material={mats.flannelRed}>
              <boxGeometry args={[0.165, 0.46, 0.165]} />
            </mesh>
            <mesh position={[0, -0.46, 0]} material={mats.flannelYoke}>
              <boxGeometry args={[0.175, 0.06, 0.175]} />
            </mesh>
            <mesh position={[0, -0.54, 0]} castShadow material={mats.workGlove}>
              <boxGeometry args={[0.145, 0.13, 0.145]} />
            </mesh>

            <group ref={handToolRef}>
              {!isChainsaw ? (
                <group
                  position={[0, -0.54, 0.24]}
                  rotation={[Math.PI * 0.42, -Math.PI * 0.5, 0]}
                  scale={0.48}
                >
                  <AxeModel tier={toolTier === 2 ? 2 : 1} />
                </group>
              ) : (
                <group
                  position={[0, -0.52, 0.34]}
                  rotation={[0, -Math.PI * 0.5, 0]}
                  scale={0.56}
                >
                  <ChainsawModel tier={(toolTier === 3 ? 3 : toolTier === 4 ? 4 : 5) as 3 | 4 | 5} />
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
            <group position={[0, 0.06, 0]} rotation={[0, Math.PI * 0.5, 0]} scale={0.36}>
              <AxeModel tier={toolTier === 2 ? 2 : 1} />
            </group>
          ) : (
            <group position={[0, 0.0, -0.05]} rotation={[0, Math.PI * 0.5, 0]} scale={0.38}>
              <ChainsawModel tier={(toolTier === 3 ? 3 : toolTier === 4 ? 4 : 5) as 3 | 4 | 5} />
            </group>
          )}
        </group>
      </group>
    </>
  );
}
