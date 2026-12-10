import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AxeModel,
  ChainsawModel,
  FuelNozzleModel,
  JerrycanModel,
} from '../assets/toolAndMachineMeshes';
import { getTreeAssets, LOG_SCALES, LOG_TINTS } from '../assets/treeGeometries';
import {
  CABIN_FLOOR_Y,
  CABIN_X,
  CABIN_Z,
  DROPOFF_CENTER_X,
  DROPOFF_CENTER_Z,
  DROPOFF_HALF_D,
  DROPOFF_HALF_W,
  FUEL_STATION_X,
  FUEL_STATION_Z,
  FUEL_ZONE_HALF_D,
  FUEL_ZONE_HALF_W,
  HARVESTER_MAX_FUEL,
  SAWMILL_INTAKE_POS,
  TreeSpecies,
  TreeState,
} from '../config/constants';
import { isCreativeTestActive } from '../config/devFlags';
import { formatKeyCode, isActionHeld, isKeyCodeMatch } from '../config/keybindings';
import {
  computeEffectiveCutDamage,
  getSpeedMultiplier,
  getToolSpec,
  getTruckSpec,
} from '../config/upgrades';
import { audioEngine } from '../engine/audioEngine';
import { resolveCabinCollisions, resolvePlayerCollisions } from '../engine/collisionSystem';
import {
  damageTree,
  getForestData,
  queryChoppableTargetsInRadius,
} from '../engine/forestData';
import { getTerrainHeight } from '../engine/terrainMath';
import {
  getHarvesterFuelPortWorld,
  getTruckFuelPortWorld,
  HOSE_ANCHOR_POS,
  HOSE_HOLSTER_POS,
  MAX_GROUND_LOGS,
  MAX_HOSE_LENGTH,
  spawnFlyingLog,
  spawnWoodChips,
  worldSim,
} from '../engine/worldSim';
import { type CabinSeatId, useGameStore } from '../store/gameStore';

const MAX_SHOULDER_VISUAL = 40;
const WALK_SPEED = 6.8;
const SPRINT_SPEED = 11.4;
const JUMP_VELOCITY = 8.4;
const GRAVITY = 23.0;
const KIOSK_X = 8.4;
const KIOSK_Z = -5.2;
const KIOSK_INTERACT_RADIUS = 6.2;

const CABIN_SEATS: Record<
  CabinSeatId,
  { sitX: number; sitZ: number; standX: number; standZ: number; yaw: number; label: string }
> = {
  sofa: {
    sitX: CABIN_X - 0.65,
    sitZ: CABIN_Z - 2.05,
    standX: CABIN_X - 1.2,
    standZ: CABIN_Z - 1.15,
    yaw: -0.35,
    label: 'sul divano',
  },
  armchair: {
    sitX: CABIN_X - 3.35,
    sitZ: CABIN_Z + 1.25,
    standX: CABIN_X - 2.5,
    standZ: CABIN_Z + 0.55,
    yaw: 2.55,
    label: 'sulla poltrona',
  },
  terrace_bench: {
    sitX: CABIN_X - 4.8,
    sitZ: CABIN_Z + 7.25,
    standX: CABIN_X - 4.8,
    standZ: CABIN_Z + 8.1,
    yaw: 0,
    label: 'sulla panca del balconcino',
  },
};
const TELESCOPE_X = CABIN_X;
const TELESCOPE_Z = CABIN_Z + 8.35;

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
const _truckPort = new THREE.Vector3();
const _harvPort = new THREE.Vector3();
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

  // Only subscribe to low-frequency hand item state to swap the active 3D held model
  const toolTier = useGameStore((s) => s.toolTier);
  const activeHotbarSlot = useGameStore((s) => s.activeHotbarSlot);
  const pumpNozzleState = useGameStore((s) => s.pumpNozzleState);
  const hasJerrycanFuel = useGameStore((s) => s.jerrycans > 0 && s.jerrycanFuel > 0.05);
  const teaDrinkActive = useGameStore((s) => s.teaDrinkActive);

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
  const lastInFuelZoneRef = useRef(false);
  const lastFuelPromptRef = useRef<string | null>(null);
  const lastCabinPromptRef = useRef<string | null>(null);
  const lastPointerUnlockMsRef = useRef(0);
  const teaAnimRef = useRef(0);
  const teaSipPlayedRef = useRef(false);
  const binoYawRef = useRef(Math.PI);
  const binoPitchRef = useRef(-0.22);
  const pourTiltRef = useRef(0);
  const pourTickRef = useRef(0);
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
      const kb = state.keybindings;

      if (
        isKeyCodeMatch(e.code, kb.minimap) &&
        !e.repeat &&
        !state.settingsOpen &&
        !state.upgradeModalOpen &&
        !state.legalModalOpen
      ) {
        state.toggleMinimapExpanded();
        return;
      }

      if (isKeyCodeMatch(e.code, kb.mute) && !e.repeat && !state.settingsOpen) {
        state.toggleAudioMuted();
        return;
      }

      if (e.code === 'Escape') {
        if (state.binocularsActive) {
          clearInputs();
          state.setBinocularsActive(false);
        } else if (state.peppinoDialogOpen) {
          clearInputs();
          state.setPeppinoDialogOpen(false);
        } else if (state.settingsOpen) {
          clearInputs();
          state.setSettingsOpen(false);
        } else if (state.upgradeModalOpen) {
          clearInputs();
          state.setUpgradeModalOpen(false);
        } else if (state.legalModalOpen) {
          clearInputs();
          state.setLegalModalOpen(false);
        } else if (performance.now() - lastPointerUnlockMsRef.current > 260) {
          clearInputs();
          state.setSettingsOpen(true);
        }
        return;
      }

      // When in Binoculars mode, E or ESC exits cleanly
      if (state.binocularsActive) {
        if (isKeyCodeMatch(e.code, kb.interact) && !e.repeat) {
          clearInputs();
          state.setBinocularsActive(false);
        }
        return;
      }

      if (
        isKeyCodeMatch(e.code, kb.upgrade) &&
        !e.repeat &&
        !state.settingsOpen &&
        !state.peppinoDialogOpen
      ) {
        clearInputs();
        state.setUpgradeModalOpen(!state.upgradeModalOpen);
        return;
      }

      if (
        state.settingsOpen ||
        state.upgradeModalOpen ||
        state.legalModalOpen ||
        state.peppinoDialogOpen ||
        state.inHarvester ||
        state.inTruck
      ) {
        return;
      }

      if (isKeyCodeMatch(e.code, kb.vehicleToggle) && !e.repeat) {
        const canHarv = state.nearHarvester && state.harvesterLevel > 0;
        const canTruck = state.nearTruck && state.truckLevel > 0;
        if (canHarv && canTruck) {
          // Board whichever vehicle is physically closer
          const dh =
            (worldSim.playerPos.x - worldSim.harvesterPos.x) ** 2 +
            (worldSim.playerPos.z - worldSim.harvesterPos.z) ** 2;
          const dt =
            (worldSim.playerPos.x - worldSim.truckPos.x) ** 2 +
            (worldSim.playerPos.z - worldSim.truckPos.z) ** 2;
          e.stopImmediatePropagation();
          clearInputs();
          if (dt <= dh) state.setInTruck(true);
          else state.setInHarvester(true);
          return;
        }
        if (canTruck) {
          e.stopImmediatePropagation();
          clearInputs();
          state.setInTruck(true);
          return;
        }
        if (canHarv) {
          e.stopImmediatePropagation();
          clearInputs();
          state.setInHarvester(true);
          return;
        }
      }

      // Manual loading of carried shoulder logs into nearby Truck flatbed
      if (isKeyCodeMatch(e.code, kb.loadTruck) && !e.repeat) {
        if (state.nearTruck && state.truckLevel > 0 && state.carriedLogs.length > 0) {
          const loaded = state.loadCarriedLogsIntoTruck();
          if (loaded.length > 0) {
            const count = Math.min(6, loaded.length);
            for (let i = 0; i < count; i++) {
              spawnFlyingLog(
                loaded[i],
                worldSim.playerPos.x,
                worldSim.playerPos.y + 1.6 + i * 0.14,
                worldSim.playerPos.z,
                worldSim.truckPos.x,
                worldSim.truckPos.y + 1.55,
                worldSim.truckPos.z,
                worldSim.truckYaw
              );
            }
          } else {
            state.triggerFuelNotice('Cassone del Camion pieno! Scarica alla Segheria');
          }
          return;
        }
      }

      if (isKeyCodeMatch(e.code, kb.cameraToggle) && !e.repeat) {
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

      if (isKeyCodeMatch(e.code, kb.hotbarTool) && !e.repeat) {
        if (state.pumpNozzleState !== 'held') {
          state.setActiveHotbarSlot(1);
        }
        return;
      }

      if (isKeyCodeMatch(e.code, kb.hotbarJerrycan) && !e.repeat) {
        if (state.pumpNozzleState !== 'held') {
          state.setActiveHotbarSlot(2);
        }
        return;
      }

      // Seated interactions inside Mountain Cabin: R drinks tea, E / Space / WASD stands up
      if (state.cabinSeatId !== null) {
        if (e.code === 'KeyR' && !e.repeat) {
          if (teaAnimRef.current <= 0) {
            teaAnimRef.current = 0.001;
            teaSipPlayedRef.current = false;
          }
          return;
        }
        if (
          !e.repeat &&
          (isKeyCodeMatch(e.code, kb.interact) ||
            isKeyCodeMatch(e.code, kb.jump) ||
            isKeyCodeMatch(e.code, kb.moveForward) ||
            isKeyCodeMatch(e.code, kb.moveBack) ||
            isKeyCodeMatch(e.code, kb.moveLeft) ||
            isKeyCodeMatch(e.code, kb.moveRight))
        ) {
          const seat = CABIN_SEATS[state.cabinSeatId];
          worldSim.playerPos.set(seat.standX, CABIN_FLOOR_Y, seat.standZ);
          teaAnimRef.current = 0;
          state.setCabinSeatId(null);
          return;
        }
      }

      if (isKeyCodeMatch(e.code, kb.interact) && !e.repeat) {
        // 1. Mountain Cabin interactions (Binoculars / Seating)
        if (state.playerLocation === 'cabin') {
          const px = worldSim.playerPos.x;
          const pz = worldSim.playerPos.z;
          if (Math.hypot(px - TELESCOPE_X, pz - TELESCOPE_Z) <= 2.4) {
            clearInputs();
            binoYawRef.current = Math.PI; // Straight South (+Z) over the valley
            binoPitchRef.current = -0.22;
            state.setBinocularsActive(true);
            return;
          }
          for (const seatKey of ['sofa', 'armchair', 'terrace_bench'] as const) {
            const seat = CABIN_SEATS[seatKey];
            if (Math.hypot(px - seat.sitX, pz - seat.sitZ) <= 2.45) {
              clearInputs();
              worldSim.playerPos.set(seat.sitX, CABIN_FLOOR_Y, seat.sitZ);
              worldSim.playerYaw = seat.yaw;
              if (state.cameraMode === 'first') {
                camYawRef.current = seat.yaw + Math.PI;
                camPitchRef.current = -0.04;
              }
              state.setCabinSeatId(seatKey);
              return;
            }
          }
          return;
        }

        // 2. Priority: Peppino Victory Ending Dialog when near Kiosk & isVictoryReady
        if (state.nearUpgradeKiosk && state.isVictoryReady) {
          e.preventDefault();
          e.stopImmediatePropagation();
          clearInputs();
          state.setPeppinoDialogOpen(true);
          return;
        }

        const fuelStationUnlocked =
          state.harvesterLevel > 0 || state.truckLevel > 0 || isCreativeTestActive(state.gameMode);
        const px = worldSim.playerPos.x;
        const pz = worldSim.playerPos.z;

        if (fuelStationUnlocked) {
          const dispDist = Math.hypot(px - HOSE_HOLSTER_POS.x, pz - HOSE_HOLSTER_POS.z);

          if (state.pumpNozzleState === 'holstered' && dispDist <= 3.1) {
            state.setPumpNozzleState('held');
            return;
          }

          if (state.pumpNozzleState === 'held') {
            if (state.truckLevel > 0) {
              getTruckFuelPortWorld(_truckPort);
              const dTruck = Math.hypot(px - _truckPort.x, pz - _truckPort.z);
              if (dTruck <= 2.9 && _truckPort.distanceTo(HOSE_ANCHOR_POS) <= MAX_HOSE_LENGTH) {
                state.setPumpNozzleState('inserted_truck');
                return;
              }
            }
            if (state.harvesterLevel > 0) {
              getHarvesterFuelPortWorld(_harvPort);
              const dHarv = Math.hypot(px - _harvPort.x, pz - _harvPort.z);
              if (dHarv <= 2.9 && _harvPort.distanceTo(HOSE_ANCHOR_POS) <= MAX_HOSE_LENGTH) {
                state.setPumpNozzleState('inserted_harvester');
                return;
              }
            }
            if (dispDist <= 3.2) {
              state.setPumpNozzleState('holstered');
              return;
            }
          }

          if (state.pumpNozzleState === 'inserted_truck' && state.truckLevel > 0) {
            getTruckFuelPortWorld(_truckPort);
            if (Math.hypot(px - _truckPort.x, pz - _truckPort.z) <= 3.2) {
              state.setPumpNozzleState('held');
              return;
            }
          }

          if (state.pumpNozzleState === 'inserted_harvester' && state.harvesterLevel > 0) {
            getHarvesterFuelPortWorld(_harvPort);
            if (Math.hypot(px - _harvPort.x, pz - _harvPort.z) <= 3.2) {
              state.setPumpNozzleState('held');
              return;
            }
          }
        }

        if (state.nearUpgradeKiosk) {
          clearInputs();
          if (state.isVictoryReady) {
            state.setPeppinoDialogOpen(true);
          } else {
            state.setUpgradeModalOpen(true);
          }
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
        state.peppinoDialogOpen ||
        state.inHarvester ||
        state.inTruck
      ) {
        return;
      }
      if (e.target !== canvas) return;

      // Left-click while seated in cabin triggers tea drinking animation!
      if (state.cabinSeatId !== null && e.button === 0) {
        if (teaAnimRef.current <= 0) {
          teaAnimRef.current = 0.001;
          teaSipPlayedRef.current = false;
        }
        return;
      }

      if (
        (state.cameraMode === 'first' || state.binocularsActive) &&
        document.pointerLockElement !== canvas
      ) {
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
      if (
        state.settingsOpen ||
        state.upgradeModalOpen ||
        state.legalModalOpen ||
        state.peppinoDialogOpen
      ) {
        return;
      }

      if (state.binocularsActive) {
        if (document.pointerLockElement === canvas || mouseDownLeftRef.current || mouseDownRightRef.current) {
          const sens = 0.0018 / Math.max(1, state.binocularsZoom * 0.45);
          binoYawRef.current = Math.max(
            Math.PI - 1.25,
            Math.min(Math.PI + 1.25, binoYawRef.current - e.movementX * sens)
          );
          binoPitchRef.current = Math.max(
            -0.72,
            Math.min(0.28, binoPitchRef.current - e.movementY * sens)
          );
        }
        return;
      }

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
      if (
        state.settingsOpen ||
        state.upgradeModalOpen ||
        state.legalModalOpen ||
        state.peppinoDialogOpen ||
        state.inHarvester ||
        state.inTruck
      ) {
        return;
      }
      if (state.binocularsActive) {
        const delta = e.deltaY < 0 ? 0.5 : -0.5;
        state.setBinocularsZoom(state.binocularsZoom + delta);
        return;
      }
      if (state.cameraMode !== 'third') return;
      camDistRef.current = Math.max(5.5, Math.min(24.0, camDistRef.current + e.deltaY * 0.008));
    };

    const onContextMenu = (e: MouseEvent) => {
      if (e.target === canvas) e.preventDefault();
    };

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === canvas;
      if (!locked) {
        lastPointerUnlockMsRef.current = performance.now();
        clearInputs();
      }
      useGameStore.getState().setPointerLocked(locked);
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
    const modalOpen =
      store.settingsOpen ||
      store.upgradeModalOpen ||
      store.legalModalOpen ||
      store.peppinoDialogOpen;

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

    // Panoramic Binoculars Mode on Mountain Cabin Terrace (smooth optical zoom + pan/tilt)
    const perspCam = camera as THREE.PerspectiveCamera;
    if (store.binocularsActive) {
      if (bodyMeshGroupRef.current) bodyMeshGroupRef.current.visible = false;
      if (fpToolGroupRef.current) fpToolGroupRef.current.visible = false;
      if (shoulderLogsRef.current) shoulderLogsRef.current.visible = false;
      camera.position.set(TELESCOPE_X, CABIN_FLOOR_Y + 1.48, TELESCOPE_Z + 0.25);
      _euler.set(binoPitchRef.current, binoYawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);
      const targetFov = 54 / Math.max(2, Math.min(8, store.binocularsZoom));
      if (Math.abs(perspCam.fov - targetFov) > 0.05) {
        perspCam.fov += (targetFov - perspCam.fov) * Math.min(1, dt * 12);
        perspCam.updateProjectionMatrix();
      }
      return;
    } else if (Math.abs(perspCam.fov - 54) > 0.05) {
      perspCam.fov += (54 - perspCam.fov) * Math.min(1, dt * 12);
      perspCam.updateProjectionMatrix();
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
    const kb = store.keybindings;

    // 1. Q / E horizontal orbit in 3rd person
    if (!isFirstPerson && !modalOpen) {
      if (keys.has('KeyQ')) camYawRef.current += dt * 1.9;
      if (keys.has('KeyE') && !store.nearUpgradeKiosk && !store.fuelInteractionPrompt) {
        camYawRef.current -= dt * 1.9;
      }
    }

    // 2. Movement input scaled by live Speed Upgrade multiplier (disabled while seated in cabin)
    const isSeated = store.cabinSeatId !== null;
    let moveForward = 0;
    let moveRight = 0;
    if (!modalOpen && !isSeated) {
      if (isActionHeld(keys, kb.moveForward) || keys.has('ArrowUp')) moveForward += 1;
      if (isActionHeld(keys, kb.moveBack) || keys.has('ArrowDown')) moveForward -= 1;
      if (isActionHeld(keys, kb.moveRight) || keys.has('ArrowRight')) moveRight += 1;
      if (isActionHeld(keys, kb.moveLeft) || keys.has('ArrowLeft')) moveRight -= 1;
    }

    const inputLen = Math.hypot(moveForward, moveRight);
    const sprinting = isActionHeld(keys, kb.sprint);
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

    // Resolve solid collisions (Mountain Cabin vs Valley structures & trees)
    const inCabin = store.playerLocation === 'cabin';
    if (inCabin) {
      if (!isSeated) {
        resolveCabinCollisions(worldSim.playerPos, 0.42);
      }
      // Compute contextual Cabin Interaction Prompt (syncs ONLY on string change)
      let nextCabinPrompt: string | null = null;
      const kInt = formatKeyCode(kb.interact);
      if (isSeated) {
        nextCabinPrompt = `Seduto — [Click Sx / R] Bevi il tè • [${kInt} / Spazio] Alzati`;
      } else if (Math.hypot(worldSim.playerPos.x - TELESCOPE_X, worldSim.playerPos.z - TELESCOPE_Z) <= 2.4) {
        nextCabinPrompt = `Premi ${kInt} per guardare nel binocolo panoramico`;
      } else {
        for (const seatKey of ['sofa', 'armchair', 'terrace_bench'] as const) {
          const seat = CABIN_SEATS[seatKey];
          if (Math.hypot(worldSim.playerPos.x - seat.sitX, worldSim.playerPos.z - seat.sitZ) <= 2.45) {
            nextCabinPrompt = `Premi ${kInt} per sederti ${seat.label}`;
            break;
          }
        }
      }
      if (nextCabinPrompt !== lastCabinPromptRef.current) {
        lastCabinPromptRef.current = nextCabinPrompt;
        store.setCabinPrompt(nextCabinPrompt);
      }
    } else {
      if (lastCabinPromptRef.current !== null) {
        lastCabinPromptRef.current = null;
        store.setCabinPrompt(null);
      }
      resolvePlayerCollisions(worldSim.playerPos, 0.42, forest);
      if (Math.abs(worldSim.playerPos.x) >= 245.5 || Math.abs(worldSim.playerPos.z) >= 245.5) {
        store.triggerEdgeMeme();
      }
    }

    // Tea Drinking Animation Timeline (0 -> 1 over 3.2s, visible in both 1st & 3rd person!)
    let teaLift = 0;
    let teaSipTilt = 0;
    if (teaAnimRef.current > 0 && isSeated) {
      teaAnimRef.current += dt / 3.2;
      const p = teaAnimRef.current;
      if (p >= 0.14 && p < 0.88 && !store.teaDrinkActive) {
        store.setTeaDrinkActive(true);
      } else if (p >= 0.88 && store.teaDrinkActive) {
        store.setTeaDrinkActive(false);
      }
      if (p >= 0.44 && !teaSipPlayedRef.current) {
        teaSipPlayedRef.current = true;
        audioEngine.playTeaSip();
      }
      if (p < 0.2) {
        teaLift = (p / 0.2) * 0.25;
      } else if (p < 0.42) {
        teaLift = 0.25 + ((p - 0.2) / 0.22) * 0.75;
      } else if (p < 0.66) {
        teaLift = 1.0;
        teaSipTilt = Math.sin(((p - 0.42) / 0.24) * Math.PI);
      } else if (p < 0.88) {
        teaLift = 1.0 - ((p - 0.66) / 0.22) * 0.75;
      } else if (p < 1.0) {
        teaLift = 0.25 * (1 - (p - 0.88) / 0.12);
      } else {
        teaAnimRef.current = 0;
        if (store.teaDrinkActive) store.setTeaDrinkActive(false);
      }
    } else if (store.teaDrinkActive) {
      teaAnimRef.current = 0;
      store.setTeaDrinkActive(false);
    }

    // Upgrade Kiosk proximity check (updates Zustand only on boolean flip)
    const kioskDistSq =
      (worldSim.playerPos.x - KIOSK_X) ** 2 + (worldSim.playerPos.z - KIOSK_Z) ** 2;
    const nearKiosk = kioskDistSq <= KIOSK_INTERACT_RADIUS * KIOSK_INTERACT_RADIUS;
    if (nearKiosk !== lastNearKioskRef.current) {
      lastNearKioskRef.current = nearKiosk;
      store.setNearUpgradeKiosk(nearKiosk);
    }

    // Parked Harvester proximity check (uses store.harvesterLevel directly for zero timing lag)
    const harvDistSq =
      store.harvesterLevel > 0
        ? (worldSim.playerPos.x - worldSim.harvesterPos.x) ** 2 +
          (worldSim.playerPos.z - worldSim.harvesterPos.z) ** 2
        : Infinity;
    const nearHarv = harvDistSq <= 5.8 * 5.8;
    if (nearHarv !== lastNearHarvesterRef.current) {
      lastNearHarvesterRef.current = nearHarv;
      store.setNearHarvester(nearHarv);
    }

    // Parked Truck proximity check (uses store.truckLevel directly for zero timing lag)
    const truckDistSq =
      store.truckLevel > 0
        ? (worldSim.playerPos.x - worldSim.truckPos.x) ** 2 +
          (worldSim.playerPos.z - worldSim.truckPos.z) ** 2
        : Infinity;
    const nearTruckNow = truckDistSq <= 5.8 * 5.8;
    if (nearTruckNow !== lastNearTruckRef.current) {
      lastNearTruckRef.current = nearTruckNow;
      store.setNearTruck(nearTruckNow);
    }

    // Fuel Station on-foot proximity, hose tether limit, jerrycan pouring & contextual E prompt
    const fuelStationUnlocked =
      store.harvesterLevel > 0 || store.truckLevel > 0 || isCreativeTestActive(store.gameMode);
    const inFuelBayOnFoot =
      fuelStationUnlocked &&
      Math.abs(worldSim.playerPos.x - FUEL_STATION_X) <= FUEL_ZONE_HALF_W + 1.2 &&
      Math.abs(worldSim.playerPos.z - FUEL_STATION_Z) <= FUEL_ZONE_HALF_D + 1.2;
    if (inFuelBayOnFoot !== lastInFuelZoneRef.current) {
      lastInFuelZoneRef.current = inFuelBayOnFoot;
      store.setInFuelZone(inFuelBayOnFoot);
    }

    const pxNow = worldSim.playerPos.x;
    const pzNow = worldSim.playerPos.z;
    const dispDist = Math.hypot(pxNow - HOSE_HOLSTER_POS.x, pzNow - HOSE_HOLSTER_POS.z);

    if (store.pumpNozzleState === 'held') {
      const hoseDist = Math.hypot(pxNow - HOSE_ANCHOR_POS.x, pzNow - HOSE_ANCHOR_POS.z);
      if (hoseDist > MAX_HOSE_LENGTH) {
        store.setPumpNozzleState('holstered');
        store.triggerFuelNotice('Tubo al limite — pistola riagganciata alla colonnina');
      }
    }

    let nearFuelTarget: 'truck' | 'harvester' | null = null;
    let nearFuelTargetDist = Infinity;
    if (store.truckLevel > 0) {
      getTruckFuelPortWorld(_truckPort);
      const d = Math.hypot(pxNow - _truckPort.x, pzNow - _truckPort.z);
      if (d <= 3.1 && d < nearFuelTargetDist) {
        nearFuelTargetDist = d;
        nearFuelTarget = 'truck';
      }
    }
    if (store.harvesterLevel > 0) {
      getHarvesterFuelPortWorld(_harvPort);
      const d = Math.hypot(pxNow - _harvPort.x, pzNow - _harvPort.z);
      if (d <= 3.1 && d < nearFuelTargetDist) {
        nearFuelTargetDist = d;
        nearFuelTarget = 'harvester';
      }
    }

    // Contextual Fuel Interaction Prompt (syncs to store ONLY when string changes)
    let nextFuelPrompt: string | null = null;
    const holdingNozzle = store.pumpNozzleState === 'held';
    const holdingJerrycan = !holdingNozzle && store.activeHotbarSlot === 2;
    const interactKeyLabel = formatKeyCode(kb.interact);

    if (fuelStationUnlocked) {
      if (store.pumpNozzleState === 'holstered' && dispDist <= 3.1) {
        nextFuelPrompt = `Premi ${interactKeyLabel} per prendere la pistola della pompa`;
      } else if (holdingNozzle) {
        if (
          nearFuelTarget === 'truck' &&
          nearFuelTargetDist <= 2.9 &&
          _truckPort.distanceTo(HOSE_ANCHOR_POS) <= MAX_HOSE_LENGTH
        ) {
          nextFuelPrompt = `Premi ${interactKeyLabel} per inserire la pompa nel serbatoio (Camion)`;
        } else if (
          nearFuelTarget === 'harvester' &&
          nearFuelTargetDist <= 2.9 &&
          _harvPort.distanceTo(HOSE_ANCHOR_POS) <= MAX_HOSE_LENGTH
        ) {
          nextFuelPrompt = `Premi ${interactKeyLabel} per inserire la pompa nel serbatoio (Harvester)`;
        } else if (dispDist <= 3.2) {
          nextFuelPrompt = `Premi ${interactKeyLabel} per riagganciare la pistola alla colonnina`;
        }
      } else if (
        store.pumpNozzleState === 'inserted_truck' &&
        nearFuelTarget === 'truck' &&
        nearFuelTargetDist <= 3.2
      ) {
        nextFuelPrompt = `Premi ${interactKeyLabel} per estrarre la pistola dal serbatoio (Camion)`;
      } else if (
        store.pumpNozzleState === 'inserted_harvester' &&
        nearFuelTarget === 'harvester' &&
        nearFuelTargetDist <= 3.2
      ) {
        nextFuelPrompt = `Premi ${interactKeyLabel} per estrarre la pistola dal serbatoio (Harvester)`;
      }
    }

    // Jerrycan pouring prompt & gradual pouring logic
    let isPouringNow = false;
    if (holdingJerrycan && nearFuelTarget !== null) {
      const hasFuelInCan = store.jerrycans > 0 && store.jerrycanFuel > 0.05;
      const targetFull =
        nearFuelTarget === 'truck'
          ? store.truckFuel >= getTruckSpec(store.truckLevel).maxFuel - 0.1
          : store.harvesterFuel >= HARVESTER_MAX_FUEL - 0.1;

      if (!hasFuelInCan) {
        if (!nextFuelPrompt) {
          nextFuelPrompt = 'Nessuna tanica piena — acquistane una alla Stazione Carburante';
        }
      } else if (targetFull) {
        if (!nextFuelPrompt) {
          nextFuelPrompt =
            nearFuelTarget === 'truck'
              ? 'Serbatoio Camion già al 100%'
              : 'Serbatoio Harvester già al 100%';
        }
      } else {
        if (!nextFuelPrompt) {
          nextFuelPrompt =
            nearFuelTarget === 'truck'
              ? 'Tieni Click Sx per versare carburante nel Camion'
              : "Tieni Click Sx per versare carburante nell'Harvester";
        }
        if (mouseDownLeftRef.current && !modalOpen) {
          isPouringNow = true;
          const targetPort = nearFuelTarget === 'truck' ? _truckPort : _harvPort;
          worldSim.pourTargetPos.copy(targetPort);

          if (!isFirstPerson) {
            worldSim.playerYaw = Math.atan2(
              targetPort.x - worldSim.playerPos.x,
              targetPort.z - worldSim.playerPos.z
            );
          }

          pourTickRef.current -= dt;
          if (pourTickRef.current <= 0) {
            pourTickRef.current = 0.06;
            const poured = store.pourJerrycanFuel(nearFuelTarget, 0.5);
            if (!poured) {
              isPouringNow = false;
              audioEngine.playNozzleClick();
              store.triggerFuelNotice('Serbatoio pieno al 100%!');
            }
          }
        }
      }
    }

    worldSim.pouringJerrycan = isPouringNow;
    if (isPouringNow) {
      audioEngine.updateFuelPourAudio(true, 'jerrycan', state.clock.elapsedTime);
    } else if (
      store.pumpNozzleState !== 'inserted_truck' &&
      store.pumpNozzleState !== 'inserted_harvester'
    ) {
      audioEngine.updateFuelPourAudio(false, 'jerrycan', state.clock.elapsedTime);
    }

    pourTiltRef.current += ((isPouringNow ? 1 : 0) - pourTiltRef.current) * Math.min(1, dt * 10);

    if (nextFuelPrompt !== lastFuelPromptRef.current) {
      lastFuelPromptRef.current = nextFuelPrompt;
      store.setFuelInteractionPrompt(nextFuelPrompt);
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
    if (isActionHeld(keys, kb.jump) && groundedRef.current && !modalOpen) {
      velYRef.current = JUMP_VELOCITY;
      groundedRef.current = false;
      audioEngine.playJump();
    }

    const wasGrounded = groundedRef.current;
    velYRef.current -= GRAVITY * dt;
    worldSim.playerPos.y += velYRef.current * dt;

    const groundY = inCabin
      ? CABIN_FLOOR_Y
      : getTerrainHeight(worldSim.playerPos.x, worldSim.playerPos.z);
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

    const canUseCuttingTool = !inCabin && !isSeated && !holdingNozzle && store.activeHotbarSlot === 1;
    const wantsChop = canUseCuttingTool && mouseDownLeftRef.current && !modalOpen;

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
      canUseCuttingTool && tool.isChainsaw && !modalOpen,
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
        // Spawn ballistic 3D wood chips & sawdust bursting out of the cut point
        const cutY =
          forest.posY[bestIdx] + (forest.state[bestIdx] === TreeState.Stump ? 0.52 : 1.15);
        spawnWoodChips(
          sp,
          forest.posX[bestIdx] - (dx / (Math.hypot(dx, dz) || 1)) * 0.35,
          cutY,
          forest.posZ[bestIdx] - (dz / (Math.hypot(dx, dz) || 1)) * 0.35,
          -dx,
          -dz,
          tool.isChainsaw ? 7 : 10
        );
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
      bodyMeshGroupRef.current.position.y = isSeated ? -0.32 : 0;
    }

    if (targetSpeed > 0.1 && groundedRef.current && !isSeated) {
      walkPhaseRef.current += dt * (sprinting ? 13.5 : 9.2) * Math.min(1.4, speedMult);
    } else {
      walkPhaseRef.current *= Math.max(0, 1 - dt * 10);
    }

    const stride = targetSpeed > 0.1 && groundedRef.current && !isSeated ? Math.sin(walkPhaseRef.current) : 0;
    const legAmp = sprinting ? 0.72 : 0.48;
    const swingWave = Math.sin(swingAnimRef.current * Math.PI);
    const chainsawVib =
      canUseCuttingTool && tool.isChainsaw && wantsChop ? Math.sin(state.clock.elapsedTime * 68) * 0.04 : 0;

    if (leftLegRef.current) leftLegRef.current.rotation.x = isSeated ? -1.42 : stride * legAmp;
    if (rightLegRef.current) rightLegRef.current.rotation.x = isSeated ? -1.42 : -stride * legAmp;
    if (leftArmRef.current) leftArmRef.current.rotation.x = isSeated ? -0.52 : -stride * legAmp * 0.8;
    if (rightArmRef.current) {
      if (isSeated) {
        // Relaxed seated arm -> smoothly lifts ceramic teacup to mouth when drinking!
        rightArmRef.current.rotation.x = -0.52 - teaLift * 1.48;
        rightArmRef.current.rotation.z = teaLift * 0.28;
      } else {
        rightArmRef.current.rotation.z = 0;
        if (holdingNozzle) {
          rightArmRef.current.rotation.x = -0.68 + stride * legAmp * 0.22;
        } else if (holdingJerrycan) {
          rightArmRef.current.rotation.x =
            -0.28 - pourTiltRef.current * 0.92 + stride * legAmp * 0.35 * (1 - pourTiltRef.current);
        } else if (tool.isChainsaw) {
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
    }
    if (handToolRef.current) {
      handToolRef.current.position.x = canUseCuttingTool ? chainsawVib * 0.6 : 0;
      handToolRef.current.rotation.x = isSeated
        ? teaSipTilt * 0.65
        : holdingJerrycan
          ? pourTiltRef.current * 0.52
          : 0;
    }

    // Keep live world coordinates of nozzle swivel & jerrycan spout updated for 3D hose & fuel drops
    const sinPY = Math.sin(worldSim.playerYaw);
    const cosPY = Math.cos(worldSim.playerYaw);
    if (!isFirstPerson) {
      if (holdingNozzle) {
        // Right hand extended forward holding nozzle swivel
        worldSim.nozzleHandPos.set(
          worldSim.playerPos.x + cosPY * 0.37 + sinPY * 0.32,
          worldSim.playerPos.y + 0.96,
          worldSim.playerPos.z - sinPY * 0.37 + cosPY * 0.32
        );
      }
      if (isPouringNow) {
        worldSim.pourOriginPos.set(
          worldSim.playerPos.x + cosPY * 0.34 + sinPY * 0.64,
          worldSim.playerPos.y + 1.24,
          worldSim.playerPos.z - sinPY * 0.34 + cosPY * 0.64
        );
      }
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
      const eyeY =
        worldSim.playerPos.y + (isSeated ? 1.24 : 1.66) + Math.abs(stride) * 0.045;
      camera.position.set(worldSim.playerPos.x, eyeY, worldSim.playerPos.z);
      _euler.set(camPitchRef.current, camYawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);

      if (fpToolGroupRef.current) {
        const showFpItem = !isSeated || store.teaDrinkActive;
        fpToolGroupRef.current.visible = showFpItem;
        _camForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
        _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);

        const bobX = stride * 0.02 + (canUseCuttingTool ? chainsawVib * 0.35 : 0);
        const bobY = Math.abs(stride) * 0.022 + (canUseCuttingTool ? chainsawVib * 0.45 : 0);
        const fpFwd = store.teaDrinkActive
          ? 0.48 - teaLift * 0.14
          : holdingNozzle
            ? 0.56
            : holdingJerrycan
              ? 0.62
              : tool.isChainsaw
                ? 0.68
                : 0.72;
        const fpRight = store.teaDrinkActive
          ? 0.26 - teaLift * 0.16
          : 0.34 + bobX - pourTiltRef.current * 0.12;
        const fpUp = store.teaDrinkActive
          ? -0.26 + teaLift * 0.17
          : -0.28 - bobY + pourTiltRef.current * 0.06;

        fpToolGroupRef.current.position
          .copy(camera.position)
          .addScaledVector(_camForward, fpFwd)
          .addScaledVector(_camRight, fpRight)
          .addScaledVector(_camUp, fpUp);
        fpToolGroupRef.current.quaternion.copy(camera.quaternion);

        if (holdingNozzle) {
          worldSim.nozzleHandPos
            .copy(fpToolGroupRef.current.position)
            .addScaledVector(_camUp, -0.14)
            .addScaledVector(_camForward, -0.06);
        }
        if (isPouringNow) {
          worldSim.pourOriginPos
            .copy(fpToolGroupRef.current.position)
            .addScaledVector(_camForward, 0.24)
            .addScaledVector(_camUp, -0.02);
        }

        if (fpToolSwingRef.current) {
          if (store.teaDrinkActive) {
            fpToolSwingRef.current.rotation.set(teaSipTilt * 0.68, -0.3, teaSipTilt * 0.15);
          } else if (holdingNozzle) {
            fpToolSwingRef.current.rotation.set(0.08, 0.1, 0);
          } else if (holdingJerrycan) {
            fpToolSwingRef.current.rotation.set(
              -pourTiltRef.current * 0.85,
              0.22 - pourTiltRef.current * 0.25,
              pourTiltRef.current * 0.38
            );
          } else if (tool.isChainsaw) {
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

      const camFloorY = inCabin
        ? CABIN_FLOOR_Y + 0.6
        : getTerrainHeight(camX, camZ) + 1.25;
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
  const holdingPumpNozzle = pumpNozzleState === 'held';
  const holdingJerrycanModel = !holdingPumpNozzle && activeHotbarSlot === 2 && hasJerrycanFuel;
  const holdingCuttingTool = !holdingPumpNozzle && activeHotbarSlot === 1;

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
              {teaDrinkActive ? (
                <group position={[0, -0.54, 0.14]}>
                  <mesh castShadow>
                    <cylinderGeometry args={[0.055, 0.048, 0.11, 10]} />
                    <meshStandardMaterial color="#f5f2eb" roughness={0.45} />
                  </mesh>
                  <mesh position={[0, 0.045, 0]}>
                    <cylinderGeometry args={[0.046, 0.046, 0.02, 10]} />
                    <meshStandardMaterial color="#92400e" roughness={0.25} />
                  </mesh>
                </group>
              ) : holdingPumpNozzle ? (
                <group position={[0, -0.52, 0.16]} rotation={[0.15, 0, 0]} scale={0.95}>
                  <FuelNozzleModel />
                </group>
              ) : holdingJerrycanModel ? (
                <group position={[0, -0.56, 0.14]} rotation={[0.08, 0, 0]} scale={0.85}>
                  <JerrycanModel />
                </group>
              ) : holdingCuttingTool ? (
                !isChainsaw ? (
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
                    <ChainsawModel
                      tier={(toolTier === 3 ? 3 : toolTier === 4 ? 4 : 5) as 3 | 4 | 5}
                    />
                  </group>
                )
              ) : null}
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

      {/* 1st-Person Viewmodel (Teacup, Evolved Axe/Chainsaw, Portable Jerrycan, or Fuel Pump Nozzle) */}
      <group ref={fpToolGroupRef} visible={false}>
        <group ref={fpToolSwingRef}>
          {teaDrinkActive ? (
            <group position={[0, 0, 0]} scale={1.15}>
              <mesh castShadow>
                <cylinderGeometry args={[0.062, 0.052, 0.13, 12]} />
                <meshStandardMaterial color="#f5f2eb" roughness={0.45} />
              </mesh>
              <mesh position={[0, 0.054, 0]}>
                <cylinderGeometry args={[0.052, 0.052, 0.02, 10]} />
                <meshStandardMaterial color="#92400e" roughness={0.25} />
              </mesh>
              <mesh position={[0.068, 0, 0]}>
                <torusGeometry args={[0.032, 0.01, 6, 10]} />
                <meshStandardMaterial color="#f5f2eb" roughness={0.45} />
              </mesh>
            </group>
          ) : holdingPumpNozzle ? (
            <group position={[0, -0.02, -0.02]} rotation={[0.12, Math.PI, 0]} scale={0.88}>
              <FuelNozzleModel />
            </group>
          ) : holdingJerrycanModel ? (
            <group position={[0, -0.04, 0.02]} rotation={[0.1, Math.PI, 0]} scale={0.68}>
              <JerrycanModel />
            </group>
          ) : holdingCuttingTool ? (
            !isChainsaw ? (
              <group position={[0, 0.06, 0]} rotation={[0, Math.PI * 0.5, 0]} scale={0.36}>
                <AxeModel tier={toolTier === 2 ? 2 : 1} />
              </group>
            ) : (
              <group position={[0, 0.0, -0.05]} rotation={[0, Math.PI * 0.5, 0]} scale={0.38}>
                <ChainsawModel tier={(toolTier === 3 ? 3 : toolTier === 4 ? 4 : 5) as 3 | 4 | 5} />
              </group>
            )
          ) : null}
        </group>
      </group>
    </>
  );
}
