import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { getTreeAssets, LOG_SCALES, LOG_TINTS } from '../assets/treeGeometries';
import {
  FUEL_STATION_X,
  FUEL_STATION_Z,
  SAWMILL_CONVEYOR_END,
  SAWMILL_CONVEYOR_START,
  TreeSpecies,
} from '../config/constants';
import { isCreativeTestActive } from '../config/devFlags';
import { getEffectiveWoodValue } from '../config/upgrades';
import { MAX_FLYING_LOGS, worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';
import { FuelStationPump } from './FuelStationPump';

const LOG_STACK_OFFSETS: ReadonlyArray<[number, number, number]> = [
  [-1.05, 0.34, 0],
  [-0.35, 0.34, 0],
  [0.35, 0.34, 0],
  [1.05, 0.34, 0],
  [-0.7, 0.94, 0],
  [0, 0.94, 0],
  [0.7, 0.94, 0],
  [-0.35, 1.54, 0],
  [0.35, 1.54, 0],
];

const ROLLER_X_POSITIONS = [-1.85, -1.2, -0.55, 0.1, 0.75, 1.4, 2.05, 2.7] as const;

// Saw cutting plane in world X (corresponds to local x = -0.35 inside conveyor group)
const SAW_CUT_WORLD_X = 0.75;
const BIN_MAX_PIECES = 10;
const MAX_CUT_PLANKS = MAX_FLYING_LOGS * 2;
const MAX_SAWDUST = 64;

const PLANK_TINTS: Record<TreeSpecies, THREE.Color> = {
  [TreeSpecies.Pine]: new THREE.Color('#d8b684'),
  [TreeSpecies.Oak]: new THREE.Color('#c79b66'),
  [TreeSpecies.Redwood]: new THREE.Color('#b8684c'),
};

interface SawdustSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export function SawmillBase() {
  const assets = useMemo(() => getTreeAssets(), []);
  const fuelStationUnlocked = useGameStore(
    (s) => s.harvesterLevel > 0 || s.truckLevel > 0 || isCreativeTestActive(s.gameMode)
  );
  const sawmillStyleLevel = useGameStore((s) => s.sawmillStyleLevel);
  const fuelStationStyleLevel = useGameStore((s) => s.fuelStationStyleLevel);
  const isVictoryReady = useGameStore((s) => s.isVictoryReady);

  useEffect(() => {
    worldSim.creativeFuelUnlocked = fuelStationUnlocked;
  }, [fuelStationUnlocked]);

  // Refs mutated inside useFrame (zero useState)
  const sawCarriageRef = useRef<THREE.Group>(null);
  const sawBladeBarRef = useRef<THREE.Group>(null);
  const rollersGroupRef = useRef<THREE.Group>(null);
  const conveyorLogsRef = useRef<THREE.InstancedMesh>(null);
  const cutPlanksRef = useRef<THREE.InstancedMesh>(null);
  const binPivotRef = useRef<THREE.Group>(null);
  const binFillRef = useRef<THREE.InstancedMesh>(null);
  const sawdustRef = useRef<THREE.InstancedMesh>(null);
  const npcTorsoRef = useRef<THREE.Group>(null);
  const npcHeadRef = useRef<THREE.Group>(null);
  const npcRightArmRef = useRef<THREE.Group>(null);
  const npcBeaconRef = useRef<THREE.Group>(null);
  const npcWaveRef = useRef(0);
  const lastNpcNearRef = useRef(false);

  // Pure ref state for bin fill & auto-empty animation
  const binCountRef = useRef(0);
  const binSpeciesRef = useRef<TreeSpecies[]>(new Array(BIN_MAX_PIECES).fill(TreeSpecies.Pine));
  const binPhaseRef = useRef<'filling' | 'hold' | 'dumping' | 'returning'>('filling');
  const binTimerRef = useRef(0);
  const sawPhaseRef = useRef(0);
  const sawdustCooldownRef = useRef(0);

  const sawdustPoolRef = useRef<SawdustSlot[]>(
    Array.from({ length: MAX_SAWDUST }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.6,
    }))
  );

  // Shared geometries for cut planks & sawdust chips
  const geometries = useMemo(() => {
    const plank = new THREE.BoxGeometry(1.18, 0.16, 0.34);
    const chip = new THREE.BoxGeometry(0.09, 0.06, 0.09);
    return { plank, chip };
  }, []);

  const materials = useMemo(() => {
    return {
      darkTimber: new THREE.MeshStandardMaterial({
        color: '#4e3726',
        roughness: 0.91,
        metalness: 0.0,
        envMapIntensity: 0.22,
      }),
      plankWood: new THREE.MeshStandardMaterial({
        color: '#825c3c',
        roughness: 0.89,
        metalness: 0.0,
        envMapIntensity: 0.22,
      }),
      lightWood: new THREE.MeshStandardMaterial({
        color: '#c9a374',
        roughness: 0.87,
        metalness: 0.0,
        envMapIntensity: 0.22,
      }),
      cutPlankMat: new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.86,
        metalness: 0.0,
        envMapIntensity: 0.22,
        flatShading: true,
      }),
      sawdustMat: new THREE.MeshStandardMaterial({
        color: '#e6c796',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      corrugatedRoof: new THREE.MeshStandardMaterial({
        color: '#5a6670',
        roughness: 0.62,
        metalness: 0.42,
        envMapIntensity: 0.32,
      }),
      kioskRoof: new THREE.MeshStandardMaterial({
        color: '#8f3a29',
        roughness: 0.72,
        metalness: 0.18,
        envMapIntensity: 0.25,
      }),
      concrete: new THREE.MeshStandardMaterial({
        color: '#7f7d77',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      hazardOrange: new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.75,
        metalness: 0.04,
        envMapIntensity: 0.24,
      }),
      hazardStripe: new THREE.MeshStandardMaterial({
        color: '#ea580c',
        roughness: 0.78,
        metalness: 0.04,
        envMapIntensity: 0.24,
      }),
      steel: new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.5,
        metalness: 0.62,
        envMapIntensity: 0.35,
      }),
      darkSteel: new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.56,
        metalness: 0.58,
        envMapIntensity: 0.3,
      }),
      rollerSteel: new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.44,
        metalness: 0.68,
        envMapIntensity: 0.35,
      }),
      sawSteel: new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.28,
        metalness: 0.86,
        envMapIntensity: 0.46,
      }),
      binMetal: new THREE.MeshStandardMaterial({
        color: '#3f5062',
        roughness: 0.64,
        metalness: 0.46,
        envMapIntensity: 0.28,
      }),
      npcVest: new THREE.MeshStandardMaterial({
        color: '#2f5e3b',
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      npcShirt: new THREE.MeshStandardMaterial({
        color: '#d97706',
        roughness: 0.93,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      npcSkin: new THREE.MeshStandardMaterial({
        color: '#e0b38d',
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      npcBeard: new THREE.MeshStandardMaterial({
        color: '#4a3525',
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      npcCap: new THREE.MeshStandardMaterial({
        color: '#1e3a5f',
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      asphaltDark: new THREE.MeshStandardMaterial({
        color: '#2b313a',
        roughness: 0.94,
        metalness: 0.02,
        envMapIntensity: 0.18,
      }),
      officeGlass: new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        roughness: 0.18,
        metalness: 0.42,
        envMapIntensity: 0.55,
      }),
      floodlightGlow: new THREE.MeshStandardMaterial({
        color: '#fef9c3',
        emissive: '#fde047',
        emissiveIntensity: 1.25,
        roughness: 0.25,
        metalness: 0.0,
      }),
      signDark: new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.82,
        metalness: 0.08,
        envMapIntensity: 0.22,
      }),
      lanternGlow: new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 0.85,
        roughness: 0.4,
        metalness: 0.0,
      }),
      pumpRed: new THREE.MeshStandardMaterial({
        color: '#c82828',
        roughness: 0.62,
        metalness: 0.18,
        envMapIntensity: 0.28,
      }),
      pumpScreen: new THREE.MeshStandardMaterial({
        color: '#a7f3d0',
        emissive: '#10b981',
        emissiveIntensity: 0.75,
        roughness: 0.35,
        metalness: 0.1,
      }),
      barrierWhite: new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.85,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
    };
  }, []);

  useLayoutEffect(() => {
    const meshes = [
      conveyorLogsRef.current,
      cutPlanksRef.current,
      binFillRef.current,
      sawdustRef.current,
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

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    const spawnChips = (wx: number, wy: number, wz: number, count: number, spread: number) => {
      const pool = sawdustPoolRef.current;
      let spawned = 0;
      for (let i = 0; i < MAX_SAWDUST && spawned < count; i++) {
        const s = pool[i];
        if (!s.active) {
          s.active = true;
          s.x = wx + (Math.random() - 0.5) * spread;
          s.y = wy + (Math.random() - 0.5) * 0.2;
          s.z = wz + (Math.random() - 0.5) * spread;
          s.vx = (Math.random() - 0.5) * 2.4;
          s.vy = 1.4 + Math.random() * 2.2;
          s.vz = (Math.random() - 0.5) * 2.4;
          s.life = 0;
          s.maxLife = 0.45 + Math.random() * 0.35;
          spawned++;
        }
      }
    };

    // 1. Animate logs arcing onto roller bed -> passing through reciprocating saw -> cut planks -> bin
    const logMesh = conveyorLogsRef.current;
    const plankMesh = cutPlanksRef.current;
    let activeOnConveyor = 0;
    let cuttingNow = false;

    if (logMesh && plankMesh) {
      let visibleLogs = 0;
      let visiblePlanks = 0;

      for (let i = 0; i < MAX_FLYING_LOGS; i++) {
        const slot = worldSim.flyingLogs[i];
        if (!slot.active) continue;

        if (slot.phase === 'arc') {
          slot.progress += dt * 2.9;
          if (slot.progress >= 1) {
            const isSawmillBound =
              Math.hypot(slot.endX - SAWMILL_CONVEYOR_START[0], slot.endZ - SAWMILL_CONVEYOR_START[2]) < 1.2;
            if (!isSawmillBound) {
              // Pure visual arc (e.g. loading onto Truck flatbed) -> finish without paying at sawmill
              slot.active = false;
              continue;
            }
            slot.phase = 'conveyor';
            slot.progress = 0;
            slot.startX = SAWMILL_CONVEYOR_START[0];
            slot.startY = SAWMILL_CONVEYOR_START[1];
            slot.startZ = SAWMILL_CONVEYOR_START[2];
            slot.endX = SAWMILL_CONVEYOR_END[0];
            slot.endY = SAWMILL_CONVEYOR_END[1];
            slot.endZ = SAWMILL_CONVEYOR_END[2];
          } else {
            const t = slot.progress;
            const arcY = Math.sin(t * Math.PI) * 1.85;
            const x = slot.startX + (slot.endX - slot.startX) * t;
            const y = slot.startY + (slot.endY - slot.startY) * t + arcY;
            const z = slot.startZ + (slot.endZ - slot.startZ) * t;

            const [sx, sy, sz] = LOG_SCALES[slot.species];
            _pos.set(x, y, z);
            _euler.set(t * Math.PI * 1.5, slot.rotY * (1 - t), 0);
            _quat.setFromEuler(_euler);
            _scale.set(sx * 0.88, sy * 0.88, sz * 0.88);
            _mat.compose(_pos, _quat, _scale);

            logMesh.setMatrixAt(visibleLogs, _mat);
            logMesh.setColorAt(visibleLogs, LOG_TINTS[slot.species]);
            visibleLogs++;
            continue;
          }
        }

        // Phase 'conveyor': whole log before saw, transforms into 2 cut planks after saw, drops into bin!
        activeOnConveyor++;
        slot.progress += dt * 0.68;

        if (slot.progress >= 1) {
          slot.active = false;
          // Award $ scaled by current wood value upgrade level + track sold wood for 85% victory goal
          const storeState = useGameStore.getState();
          storeState.addMoney(getEffectiveWoodValue(slot.species, storeState.valueLevel));
          storeState.addWoodSold(1);

          // Increment visual collection bin fill level (if not currently dumping)
          if (binPhaseRef.current === 'filling') {
            const idx = binCountRef.current;
            if (idx < BIN_MAX_PIECES) {
              binSpeciesRef.current[idx] = slot.species;
              binCountRef.current = idx + 1;
              spawnChips(SAWMILL_CONVEYOR_END[0] - 0.45, 0.9, SAWMILL_CONVEYOR_END[2], 4, 0.6);
              if (binCountRef.current >= BIN_MAX_PIECES) {
                binPhaseRef.current = 'hold';
                binTimerRef.current = 0;
              }
            }
          }
          continue;
        }

        const t = slot.progress;
        const x = slot.startX + (slot.endX - slot.startX) * t;
        const z = slot.startZ;

        // Check if log is actively under the reciprocating saw blade
        if (Math.abs(x - SAW_CUT_WORLD_X) < 0.72) {
          cuttingNow = true;
        }

        if (x > SAW_CUT_WORLD_X) {
          // Whole bark log approaching the saw
          const [sx, sy, sz] = LOG_SCALES[slot.species];
          const vib = Math.abs(x - SAW_CUT_WORLD_X) < 0.72 ? Math.sin(state.clock.elapsedTime * 55) * 0.02 : 0;
          _pos.set(x, slot.startY + vib, z);
          _euler.set(0, 0, 0);
          _quat.setFromEuler(_euler);
          _scale.set(sx * 0.88, sy * 0.88, sz * 0.88);
          _mat.compose(_pos, _quat, _scale);

          logMesh.setMatrixAt(visibleLogs, _mat);
          logMesh.setColorAt(visibleLogs, LOG_TINTS[slot.species]);
          visibleLogs++;
        } else {
          // Cut lumber planks exiting the saw & tipping into the collection bin at the end (t > 0.86)
          const dropT = t > 0.86 ? (t - 0.86) / 0.14 : 0;
          const dropX = x - dropT * 0.55;
          const dropY = slot.startY - 0.04 - dropT * dropT * 0.85;
          const tipZ = dropT * 0.95;

          const tint = PLANK_TINTS[slot.species];
          for (const zOff of [-0.21, 0.21]) {
            if (visiblePlanks >= MAX_CUT_PLANKS) break;
            _pos.set(dropX, dropY, z + zOff);
            _euler.set(0, 0, tipZ);
            _quat.setFromEuler(_euler);
            _scale.set(1, 1, 1);
            _mat.compose(_pos, _quat, _scale);
            plankMesh.setMatrixAt(visiblePlanks, _mat);
            plankMesh.setColorAt(visiblePlanks, tint);
            visiblePlanks++;
          }
        }
      }

      for (let j = visibleLogs; j < MAX_FLYING_LOGS; j++) {
        logMesh.setMatrixAt(j, _zeroMatrix);
      }
      for (let j = visiblePlanks; j < MAX_CUT_PLANKS; j++) {
        plankMesh.setMatrixAt(j, _zeroMatrix);
      }
      logMesh.instanceMatrix.needsUpdate = true;
      plankMesh.instanceMatrix.needsUpdate = true;
      if (logMesh.instanceColor) logMesh.instanceColor.needsUpdate = true;
      if (plankMesh.instanceColor) plankMesh.instanceColor.needsUpdate = true;
    }

    // 2. Realistic Reciprocating Saw Motion (NO 360° spin!) + Sawdust chips
    const sawSpeed = cuttingNow ? 28.0 : activeOnConveyor > 0 ? 12.0 : 4.2;
    sawPhaseRef.current += dt * sawSpeed;

    if (sawCarriageRef.current) {
      // Smooth vertical plunge onto the log when cutting, resting raised when idle
      const targetY = cuttingNow ? 1.18 : 1.54;
      sawCarriageRef.current.position.y += (targetY - sawCarriageRef.current.position.y) * Math.min(1, dt * 14);
    }

    if (sawBladeBarRef.current) {
      // Controlled reciprocating back-and-forth linear stroke along Z + limited angular rock (max ±0.16 rad)
      const strokeAmp = cuttingNow ? 0.24 : 0.08;
      const rockAmp = cuttingNow ? 0.14 : 0.04;
      sawBladeBarRef.current.position.z = Math.sin(sawPhaseRef.current) * strokeAmp;
      sawBladeBarRef.current.rotation.x = Math.cos(sawPhaseRef.current) * rockAmp;
    }

    if (cuttingNow) {
      sawdustCooldownRef.current -= dt;
      if (sawdustCooldownRef.current <= 0) {
        sawdustCooldownRef.current = 0.06;
        spawnChips(SAW_CUT_WORLD_X, 1.38, -2.65, 3, 0.35);
      }
    }

    // 3. Spin conveyor rollers
    if (rollersGroupRef.current) {
      const rollerSpeed =
        activeOnConveyor > 0 || (worldSim.inDropoffZone && useGameStore.getState().carriedLogs.length > 0)
          ? 9.0
          : 2.0;
      const children = rollersGroupRef.current.children;
      for (let i = 0; i < children.length; i++) {
        children[i].rotation.y += dt * rollerSpeed;
      }
    }

    // 4. Collection Bin Auto-Empty Tilt Animation & Stacked Fill Pile (InstancedMesh)
    let binTilt = 0;
    if (binPhaseRef.current === 'hold') {
      binTimerRef.current += dt;
      if (binTimerRef.current >= 0.45) {
        binPhaseRef.current = 'dumping';
        binTimerRef.current = 0;
      }
    } else if (binPhaseRef.current === 'dumping') {
      binTimerRef.current += dt * 2.2;
      const t = Math.min(1, binTimerRef.current);
      // Smooth ease-in-out tilt to ~62 degrees
      binTilt = (t * t * (3 - 2 * t)) * 1.08;
      if (t >= 1) {
        // Dump contents & burst sawdust/chips
        spawnChips(SAWMILL_CONVEYOR_END[0] - 1.1, 0.85, SAWMILL_CONVEYOR_END[2], 14, 0.9);
        binCountRef.current = 0;
        binPhaseRef.current = 'returning';
        binTimerRef.current = 0;
      }
    } else if (binPhaseRef.current === 'returning') {
      binTimerRef.current += dt * 1.8;
      const t = Math.min(1, binTimerRef.current);
      binTilt = (1 - t * t * (3 - 2 * t)) * 1.08;
      if (t >= 1) {
        binTilt = 0;
        binPhaseRef.current = 'filling';
        binTimerRef.current = 0;
      }
    }

    if (binPivotRef.current) {
      binPivotRef.current.rotation.z = binTilt;
    }

    // Update visible stacked lumber pieces inside the collection bin
    const fillMesh = binFillRef.current;
    if (fillMesh) {
      const count = binCountRef.current;
      for (let i = 0; i < BIN_MAX_PIECES; i++) {
        if (i < count) {
          const layer = Math.floor(i / 2);
          const side = i % 2 === 0 ? -0.32 : 0.32;
          const jitterYaw = ((i * 37) % 10 - 5) * 0.025;
          _pos.set(0, 0.22 + layer * 0.175, side);
          _euler.set(0, jitterYaw, 0);
          _quat.setFromEuler(_euler);
          _scale.set(0.92, 0.95, 0.95);
          _mat.compose(_pos, _quat, _scale);
          fillMesh.setMatrixAt(i, _mat);
          fillMesh.setColorAt(i, PLANK_TINTS[binSpeciesRef.current[i]]);
        } else {
          fillMesh.setMatrixAt(i, _zeroMatrix);
        }
      }
      fillMesh.instanceMatrix.needsUpdate = true;
      if (fillMesh.instanceColor) fillMesh.instanceColor.needsUpdate = true;
    }

    // 5. Update Sawdust / Wood Chip Particles (InstancedMesh)
    const dustMesh = sawdustRef.current;
    if (dustMesh) {
      const pool = sawdustPoolRef.current;
      let vis = 0;
      for (let i = 0; i < MAX_SAWDUST; i++) {
        const s = pool[i];
        if (!s.active) continue;
        s.life += dt;
        if (s.life >= s.maxLife) {
          s.active = false;
          continue;
        }
        s.vy -= 9.5 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        const fade = 1 - s.life / s.maxLife;
        _pos.set(s.x, s.y, s.z);
        _euler.set(s.life * 8, s.life * 6, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(fade);
        _mat.compose(_pos, _quat, _scale);
        dustMesh.setMatrixAt(vis++, _mat);
      }
      for (let j = vis; j < MAX_SAWDUST; j++) {
        dustMesh.setMatrixAt(j, _zeroMatrix);
      }
      dustMesh.instanceMatrix.needsUpdate = true;
    }

    // 6. Subtle pulse on drop-off zone frame when player is inside
    const pulse = worldSim.inDropoffZone
      ? 0.25 + Math.sin(state.clock.elapsedTime * 8) * 0.15
      : 0;
    materials.hazardOrange.emissive.setHex(0xd97706);
    materials.hazardOrange.emissiveIntensity = pulse;

    // 7. Upgrade Kiosk NPC ("Beppe") idle breathing, head-tracking toward player & greeting wave
    const elapsed = state.clock.elapsedTime;
    const dxNpc = worldSim.playerPos.x - 8.4;
    const dzNpc = worldSim.playerPos.z - -5.2;
    const distNpc = Math.hypot(dxNpc, dzNpc);
    const nearKioskNpc = distNpc < 6.4;

    if (nearKioskNpc && !lastNpcNearRef.current) {
      npcWaveRef.current = 1.6;
      const st = useGameStore.getState();
      if (st.appScreen === 'playing' && !st.upgradeModalOpen) {
        st.triggerNpcDialogue('greet');
      }
    }
    lastNpcNearRef.current = nearKioskNpc;

    if (npcTorsoRef.current) {
      npcTorsoRef.current.position.y = 0.28 + Math.sin(elapsed * 2.2) * 0.016;
    }
    if (npcHeadRef.current) {
      let targetHeadYaw = Math.sin(elapsed * 0.7) * 0.15;
      if (distNpc < 15.0) {
        // Convert world direction to Kiosk local frame (kiosk rotY = -0.58)
        const worldYaw = Math.atan2(dxNpc, dzNpc);
        let rel = worldYaw - -0.58;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        targetHeadYaw = Math.max(-0.95, Math.min(0.95, rel));
      }
      npcHeadRef.current.rotation.y +=
        (targetHeadYaw - npcHeadRef.current.rotation.y) * Math.min(1, dt * 6);
    }
    if (npcRightArmRef.current) {
      if (npcWaveRef.current > 0) {
        npcWaveRef.current = Math.max(0, npcWaveRef.current - dt);
        npcRightArmRef.current.rotation.x = -2.25;
        npcRightArmRef.current.rotation.z = -0.25 + Math.sin(elapsed * 14) * 0.28;
      } else {
        npcRightArmRef.current.rotation.x += (-0.22 - npcRightArmRef.current.rotation.x) * Math.min(1, dt * 6);
        npcRightArmRef.current.rotation.z += (0 - npcRightArmRef.current.rotation.z) * Math.min(1, dt * 6);
      }
    }
    if (npcBeaconRef.current) {
      npcBeaconRef.current.position.y = 2.48 + Math.sin(elapsed * 4.5) * 0.14;
      npcBeaconRef.current.rotation.y = elapsed * 2.2;
    }
  });

  return (
    <group name="sawmill-base" position={[0, 0, 0]}>
      {/* Central compacted gravel ring accent */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} receiveShadow>
        <circleGeometry args={[17.5, 48]} />
        <meshStandardMaterial
          color="#8f7a5e"
          roughness={0.96}
          metalness={0.0}
          envMapIntensity={0.2}
        />
      </mesh>

      {/* Animated Whole Logs on Arc/Conveyor (InstancedMesh) */}
      <instancedMesh
        ref={conveyorLogsRef}
        args={[assets.logGeometry, assets.stumpAndLogMaterial, MAX_FLYING_LOGS]}
        castShadow
        receiveShadow
      />

      {/* Animated Cut Lumber Planks exiting the Saw into the Collection Bin (InstancedMesh) */}
      <instancedMesh
        ref={cutPlanksRef}
        args={[geometries.plank, materials.cutPlankMat, MAX_CUT_PLANKS]}
        castShadow
        receiveShadow
      />

      {/* Sawdust / Wood Chip Particles (InstancedMesh) */}
      <instancedMesh
        ref={sawdustRef}
        args={[geometries.chip, materials.sawdustMat, MAX_SAWDUST]}
      />

      {/* ================================================================
          1. SEGHERIA / CAPANNONE IN LEGNO E LAMIERA
         ================================================================ */}
      <group position={[-4.5, 0, -4.0]}>
        <mesh position={[0, 0.14, 0]} receiveShadow castShadow material={materials.concrete}>
          <boxGeometry args={[10.4, 0.28, 7.2]} />
        </mesh>

        <mesh position={[0, 2.25, -3.25]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[9.6, 4.0, 0.3]} />
        </mesh>
        <mesh position={[-4.65, 2.25, 0]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[0.3, 4.0, 6.4]} />
        </mesh>
        <mesh position={[4.65, 2.25, -1.75]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[0.3, 4.0, 2.9]} />
        </mesh>

        {[
          [-4.65, -3.25],
          [0, -3.25],
          [4.65, -3.25],
          [-4.65, 3.25],
          [0, 3.25],
          [4.65, 3.25],
        ].map(([px, pz], idx) => (
          <mesh
            key={idx}
            position={[px, 2.3, pz]}
            castShadow
            receiveShadow
            material={materials.darkTimber}
          >
            <boxGeometry args={[0.42, 4.2, 0.42]} />
          </mesh>
        ))}

        <mesh position={[0, 4.25, 3.25]} castShadow receiveShadow material={materials.darkTimber}>
          <boxGeometry args={[9.8, 0.34, 0.34]} />
        </mesh>

        <mesh
          position={[0, 5.15, -1.85]}
          rotation={[0.36, 0, 0]}
          castShadow
          receiveShadow
          material={materials.corrugatedRoof}
        >
          <boxGeometry args={[11.2, 0.18, 4.5]} />
        </mesh>
        <mesh
          position={[0, 5.15, 1.85]}
          rotation={[-0.36, 0, 0]}
          castShadow
          receiveShadow
          material={materials.corrugatedRoof}
        >
          <boxGeometry args={[11.2, 0.18, 4.5]} />
        </mesh>
        <mesh position={[0, 5.95, 0]} castShadow material={materials.steel}>
          <boxGeometry args={[11.25, 0.22, 0.35]} />
        </mesh>

        <mesh position={[-3.2, 6.2, -1.8]} castShadow material={materials.steel}>
          <cylinderGeometry args={[0.32, 0.38, 3.2, 10]} />
        </mesh>

        <mesh position={[0, 4.45, 3.48]} castShadow material={materials.signDark}>
          <boxGeometry args={[4.8, 0.82, 0.14]} />
        </mesh>
        <Text
          position={[0, 4.46, 3.57]}
          fontSize={0.42}
          color="#fbbf24"
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          SEGHERIA CENTRALE
        </Text>

        {/* ============================================================
            ROLLER CONVEYOR + RECIPROCATING SAW + COLLECTION BIN
           ============================================================ */}
        <group position={[5.6, 0.28, 1.35]}>
          {/* Steel side rails */}
          <mesh position={[0.45, 0.78, -0.72]} castShadow receiveShadow material={materials.steel}>
            <boxGeometry args={[5.1, 0.18, 0.12]} />
          </mesh>
          <mesh position={[0.45, 0.78, 0.72]} castShadow receiveShadow material={materials.steel}>
            <boxGeometry args={[5.1, 0.18, 0.12]} />
          </mesh>
          <mesh position={[0.45, 0.62, 0]} receiveShadow material={materials.signDark}>
            <boxGeometry args={[4.95, 0.12, 1.28]} />
          </mesh>

          {/* Support legs */}
          {[
            [-1.9, -0.66],
            [-1.9, 0.66],
            [0.45, -0.66],
            [0.45, 0.66],
            [2.75, -0.66],
            [2.75, 0.66],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, 0.35, lz]} castShadow material={materials.steel}>
              <boxGeometry args={[0.14, 0.7, 0.14]} />
            </mesh>
          ))}

          {/* Rotating conveyor rollers */}
          <group ref={rollersGroupRef}>
            {ROLLER_X_POSITIONS.map((rx, i) => (
              <mesh
                key={i}
                position={[rx, 0.84, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                castShadow
                material={materials.rollerSteel}
              >
                <cylinderGeometry args={[0.095, 0.095, 1.32, 8]} />
              </mesh>
            ))}
          </group>

          {/* Reciprocating Cross-Cut Saw Portal Frame (at local x = -0.35, world x = 0.75) */}
          <group position={[-0.35, 0, 0]}>
            {/* Portal upright guide columns */}
            <mesh position={[0, 1.25, -0.86]} castShadow material={materials.darkSteel}>
              <boxGeometry args={[0.2, 2.25, 0.18]} />
            </mesh>
            <mesh position={[0, 1.25, 0.86]} castShadow material={materials.darkSteel}>
              <boxGeometry args={[0.2, 2.25, 0.18]} />
            </mesh>
            {/* Top crossbeam */}
            <mesh position={[0, 2.34, 0]} castShadow material={materials.steel}>
              <boxGeometry args={[0.26, 0.2, 1.94]} />
            </mesh>

            {/* Vertical plunging saw carriage */}
            <group ref={sawCarriageRef} position={[0, 1.54, 0]}>
              {/* Guide slider collars */}
              <mesh position={[0, 0.18, -0.84]} material={materials.hazardOrange}>
                <boxGeometry args={[0.24, 0.22, 0.22]} />
              </mesh>
              <mesh position={[0, 0.18, 0.84]} material={materials.hazardOrange}>
                <boxGeometry args={[0.24, 0.22, 0.22]} />
              </mesh>

              {/* Reciprocating toothed saw bar (moves back & forth + rocks, NEVER 360°!) */}
              <group ref={sawBladeBarRef}>
                {/* Upper steel spine & slim safety guard */}
                <mesh position={[0, 0.14, 0]} castShadow material={materials.darkSteel}>
                  <boxGeometry args={[0.1, 0.14, 1.52]} />
                </mesh>
                {/* Main metallic saw blade plate */}
                <mesh position={[0, 0, 0]} castShadow material={materials.sawSteel}>
                  <boxGeometry args={[0.035, 0.22, 1.44]} />
                </mesh>
                {/* Central arbor bolt */}
                <mesh position={[0, 0.04, 0]} rotation={[0, 0, Math.PI / 2]} material={materials.steel}>
                  <cylinderGeometry args={[0.065, 0.065, 0.14, 10]} />
                </mesh>
                {/* Visible cutting teeth along lower blade edge */}
                {[-0.6, -0.43, -0.26, -0.09, 0.09, 0.26, 0.43, 0.6].map((tz, ti) => (
                  <mesh
                    key={ti}
                    position={[0, -0.135, tz]}
                    rotation={[Math.PI / 4, 0, 0]}
                    material={materials.sawSteel}
                  >
                    <boxGeometry args={[0.032, 0.085, 0.085]} />
                  </mesh>
                ))}
              </group>
            </group>
          </group>

          {/* ============================================================
              COLLECTION BIN / CASSONE DI RACCOLTA AT END OF CONVEYOR
              (Fills visibly up to 10 cut pieces, then tilts & auto-empties!)
             ============================================================ */}
          <group position={[-2.95, 0, 0]}>
            {/* Stationary steel cradle legs */}
            <mesh position={[0, 0.22, -0.82]} castShadow material={materials.darkSteel}>
              <boxGeometry args={[0.22, 0.44, 0.14]} />
            </mesh>
            <mesh position={[0, 0.22, 0.82]} castShadow material={materials.darkSteel}>
              <boxGeometry args={[0.22, 0.44, 0.14]} />
            </mesh>

            {/* Pivoting Bin Hopper */}
            <group ref={binPivotRef} position={[0, 0.12, 0]}>
              {/* Bin floor */}
              <mesh position={[0, 0.08, 0]} castShadow receiveShadow material={materials.binMetal}>
                <boxGeometry args={[1.45, 0.12, 1.48]} />
              </mesh>
              {/* Front, back, left, right reinforced hopper walls */}
              <mesh position={[-0.68, 0.56, 0]} castShadow receiveShadow material={materials.binMetal}>
                <boxGeometry args={[0.1, 0.92, 1.48]} />
              </mesh>
              <mesh position={[0.68, 0.42, 0]} castShadow receiveShadow material={materials.binMetal}>
                <boxGeometry args={[0.1, 0.64, 1.48]} />
              </mesh>
              <mesh position={[0, 0.56, -0.7]} castShadow receiveShadow material={materials.binMetal}>
                <boxGeometry args={[1.45, 0.92, 0.1]} />
              </mesh>
              <mesh position={[0, 0.56, 0.7]} castShadow receiveShadow material={materials.binMetal}>
                <boxGeometry args={[1.45, 0.92, 0.1]} />
              </mesh>
              {/* High-visibility yellow top rim trim */}
              <mesh position={[0, 1.03, -0.7]} material={materials.hazardOrange}>
                <boxGeometry args={[1.5, 0.06, 0.13]} />
              </mesh>
              <mesh position={[0, 1.03, 0.7]} material={materials.hazardOrange}>
                <boxGeometry args={[1.5, 0.06, 0.13]} />
              </mesh>

              {/* Stacked Cut Lumber Pieces accumulating inside the bin (InstancedMesh) */}
              <instancedMesh
                ref={binFillRef}
                args={[geometries.plank, materials.cutPlankMat, BIN_MAX_PIECES]}
                castShadow
                receiveShadow
              />
            </group>
          </group>
        </group>

        {/* === CUMULATIVE AESTHETIC UPGRADES: SEGHERIA CENTRALE (Lv. 1..3) === */}
        {sawmillStyleLevel >= 1 && (
          <group name="sawmill-style-lv1">
            {/* Industrial concrete apron & timber/steel rear safety fencing */}
            <mesh position={[0, 0.04, 0.3]} receiveShadow material={materials.concrete}>
              <boxGeometry args={[12.8, 0.08, 9.6]} />
            </mesh>
            {[-5.6, -2.8, 0, 2.8, 5.6].map((fx, fi) => (
              <mesh key={fi} position={[fx, 0.55, -4.35]} castShadow material={materials.darkTimber}>
                <boxGeometry args={[0.16, 1.05, 0.16]} />
              </mesh>
            ))}
            <mesh position={[0, 0.85, -4.35]} castShadow material={materials.hazardOrange}>
              <boxGeometry args={[11.4, 0.14, 0.08]} />
            </mesh>
            {/* Neat stacked plank rack beside west wall */}
            <mesh position={[-5.75, 0.35, -0.5]} castShadow material={materials.lightWood}>
              <boxGeometry args={[1.1, 0.55, 2.6]} />
            </mesh>
          </group>
        )}

        {sawmillStyleLevel >= 2 && (
          <group name="sawmill-style-lv2">
            {/* Exposed steel structural trusses & illuminated sign header + work floodlights */}
            <mesh position={[0, 4.18, 0]} castShadow material={materials.steel}>
              <boxGeometry args={[10.2, 0.24, 0.24]} />
            </mesh>
            <mesh position={[0, 5.05, 3.5]} material={materials.lanternGlow}>
              <boxGeometry args={[5.1, 0.14, 0.16]} />
            </mesh>
            {[-4.2, 4.2].map((lx, li) => (
              <group key={li} position={[lx, 4.65, 3.65]}>
                <mesh material={materials.darkSteel}>
                  <boxGeometry args={[0.48, 0.26, 0.22]} />
                </mesh>
                <mesh position={[0, 0, 0.12]} material={materials.floodlightGlow}>
                  <boxGeometry args={[0.38, 0.18, 0.04]} />
                </mesh>
              </group>
            ))}
          </group>
        )}

        {sawmillStyleLevel >= 3 && (
          <group name="sawmill-style-lv3">
            {/* Tall Industrial Sawdust Silo & Overhead Cyclone Duct */}
            <group position={[-6.4, 0, -2.2]}>
              <mesh position={[0, 3.1, 0]} castShadow receiveShadow material={materials.rollerSteel}>
                <cylinderGeometry args={[1.35, 1.48, 6.2, 20]} />
              </mesh>
              <mesh position={[0, 6.75, 0]} castShadow material={materials.hazardOrange}>
                <coneGeometry args={[1.42, 1.25, 20]} />
              </mesh>
              <mesh position={[1.45, 5.1, 0.2]} rotation={[0, 0, Math.PI / 2]} castShadow material={materials.steel}>
                <cylinderGeometry args={[0.24, 0.24, 2.6, 12]} />
              </mesh>
            </group>
            {/* Glazed Foreman's Office Annex on rear-east corner */}
            <group position={[6.1, 0, -3.1]}>
              <mesh position={[0, 1.55, 0]} castShadow receiveShadow material={materials.darkSteel}>
                <boxGeometry args={[2.7, 3.1, 3.0]} />
              </mesh>
              <mesh position={[0, 3.18, 0]} castShadow material={materials.corrugatedRoof}>
                <boxGeometry args={[3.0, 0.16, 3.3]} />
              </mesh>
              <mesh position={[0, 1.85, 1.52]} material={materials.officeGlass}>
                <boxGeometry args={[2.0, 1.15, 0.06]} />
              </mesh>
              <mesh position={[1.37, 1.85, 0]} material={materials.officeGlass}>
                <boxGeometry args={[0.06, 1.15, 2.0]} />
              </mesh>
            </group>
            {/* Warm Perimeter Yard Lantern Posts */}
            {[
              [-5.8, 3.8],
              [5.8, 3.8],
            ].map(([px, pz], pi) => (
              <group key={pi} position={[px, 0, pz]}>
                <mesh position={[0, 1.65, 0]} castShadow material={materials.darkSteel}>
                  <cylinderGeometry args={[0.08, 0.1, 3.3, 10]} />
                </mesh>
                <mesh position={[0, 3.35, 0]} material={materials.floodlightGlow}>
                  <sphereGeometry args={[0.22, 12, 12]} />
                </mesh>
              </group>
            ))}
          </group>
        )}
      </group>

      {/* ================================================================
          2. PIAZZOLA DI SCARICO LEGNA (LOG DROP-OFF ZONE)
         ================================================================ */}
      <group position={[5.2, 0, 4.8]}>
        <mesh position={[0, 0.06, 0]} receiveShadow material={materials.concrete}>
          <boxGeometry args={[7.2, 0.12, 5.4]} />
        </mesh>

        <mesh position={[0, 0.13, -2.55]} receiveShadow material={materials.hazardOrange}>
          <boxGeometry args={[7.3, 0.04, 0.32]} />
        </mesh>
        <mesh position={[0, 0.13, 2.55]} receiveShadow material={materials.hazardOrange}>
          <boxGeometry args={[7.3, 0.04, 0.32]} />
        </mesh>
        <mesh position={[-3.48, 0.13, 0]} receiveShadow material={materials.hazardOrange}>
          <boxGeometry args={[0.32, 0.04, 5.4]} />
        </mesh>
        <mesh position={[3.48, 0.13, 0]} receiveShadow material={materials.hazardOrange}>
          <boxGeometry args={[0.32, 0.04, 5.4]} />
        </mesh>

        {[-2.0, 0, 2.0].map((sx, idx) => (
          <mesh key={idx} position={[sx, 0.125, 0]} receiveShadow material={materials.hazardStripe}>
            <boxGeometry args={[0.22, 0.02, 3.8]} />
          </mesh>
        ))}

        {[
          [-3.45, -2.55],
          [3.45, -2.55],
          [-3.45, 2.55],
          [3.45, 2.55],
        ].map(([bx, bz], i) => (
          <group key={i} position={[bx, 0, bz]}>
            <mesh position={[0, 0.48, 0]} castShadow material={materials.hazardOrange}>
              <cylinderGeometry args={[0.11, 0.13, 0.96, 8]} />
            </mesh>
            <mesh position={[0, 0.78, 0]} castShadow material={materials.signDark}>
              <cylinderGeometry args={[0.118, 0.118, 0.16, 8]} />
            </mesh>
          </group>
        ))}

        <group position={[0, 0, -3.25]}>
          <mesh position={[-1.4, 1.35, 0]} castShadow material={materials.darkTimber}>
            <boxGeometry args={[0.16, 2.7, 0.16]} />
          </mesh>
          <mesh position={[1.4, 1.35, 0]} castShadow material={materials.darkTimber}>
            <boxGeometry args={[0.16, 2.7, 0.16]} />
          </mesh>
          <mesh position={[0, 2.25, 0]} castShadow material={materials.signDark}>
            <boxGeometry args={[3.4, 0.95, 0.14]} />
          </mesh>
          <mesh position={[0, 2.25, 0.075]} material={materials.hazardOrange}>
            <boxGeometry args={[3.24, 0.79, 0.02]} />
          </mesh>
          <mesh position={[0, 2.25, 0.088]} material={materials.signDark}>
            <boxGeometry args={[3.1, 0.65, 0.02]} />
          </mesh>
          <Text
            position={[0, 2.34, 0.11]}
            fontSize={0.28}
            color="#fbbf24"
            anchorX="center"
            anchorY="middle"
            fontWeight={700}
          >
            SCARICO LEGNA
          </Text>
          <Text
            position={[0, 2.04, 0.11]}
            fontSize={0.16}
            color="#f8fafc"
            anchorX="center"
            anchorY="middle"
          >
            VENDITA AUTOMATICA
          </Text>
        </group>
      </group>

      {/* ================================================================
          3. CATASTA DI TRONCHI (TIMBER LOG STACK)
         ================================================================ */}
      <group position={[-7.2, 0, 5.4]} rotation={[0, 0.32, 0]}>
        <mesh position={[0, 0.12, -1.6]} castShadow receiveShadow material={materials.darkTimber}>
          <boxGeometry args={[3.6, 0.24, 0.26]} />
        </mesh>
        <mesh position={[0, 0.12, 1.6]} castShadow receiveShadow material={materials.darkTimber}>
          <boxGeometry args={[3.6, 0.24, 0.26]} />
        </mesh>
        {[
          [-1.65, -1.6],
          [1.65, -1.6],
          [-1.65, 1.6],
          [1.65, 1.6],
        ].map(([sx, sz], i) => (
          <mesh key={i} position={[sx, 0.95, sz]} castShadow material={materials.darkTimber}>
            <boxGeometry args={[0.16, 1.7, 0.16]} />
          </mesh>
        ))}

        {LOG_STACK_OFFSETS.map(([lx, ly, lz], i) => (
          <group key={i} position={[lx, ly, lz]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh castShadow receiveShadow material={materials.darkTimber}>
              <cylinderGeometry args={[0.31, 0.33, 4.4, 9]} />
            </mesh>
            <mesh position={[0, 2.21, 0]} material={materials.lightWood}>
              <cylinderGeometry args={[0.27, 0.27, 0.02, 9]} />
            </mesh>
            <mesh position={[0, -2.21, 0]} material={materials.lightWood}>
              <cylinderGeometry args={[0.27, 0.27, 0.02, 9]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ================================================================
          4. CHIOSCO UPGRADE (INSEGNA CENTRATA & DETTAGLI CURATI — CLICCABILE)
         ================================================================ */}
      <group
        position={[8.4, 0, -5.2]}
        rotation={[0, -0.58, 0]}
        onClick={(e) => {
          e.stopPropagation();
          const st = useGameStore.getState();
          if (st.isVictoryReady) {
            st.setPeppinoDialogOpen(true);
          } else {
            st.setUpgradeModalOpen(true);
          }
        }}
      >
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[4.6, 0.28, 3.8]} />
        </mesh>
        <mesh position={[0, 0.07, 2.1]} receiveShadow material={materials.darkTimber}>
          <boxGeometry args={[3.6, 0.14, 0.45]} />
        </mesh>

        <mesh position={[0, 0.78, 1.35]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[4.0, 1.0, 0.65]} />
        </mesh>
        <mesh position={[0, 1.32, 1.38]} castShadow receiveShadow material={materials.lightWood}>
          <boxGeometry args={[4.28, 0.12, 0.88]} />
        </mesh>

        <mesh position={[0, 1.78, -1.55]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[4.1, 3.05, 0.24]} />
        </mesh>
        <mesh position={[-1.98, 0.9, 0]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[0.18, 1.25, 2.9]} />
        </mesh>
        <mesh position={[1.98, 0.9, 0]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[0.18, 1.25, 2.9]} />
        </mesh>

        {/* Rear tool shelf with stacked mini planks & toolbox */}
        <mesh position={[0, 1.45, -1.2]} castShadow material={materials.darkTimber}>
          <boxGeometry args={[3.4, 0.1, 0.5]} />
        </mesh>
        <mesh position={[0, 2.15, -1.2]} castShadow material={materials.darkTimber}>
          <boxGeometry args={[3.4, 0.1, 0.5]} />
        </mesh>
        <mesh position={[-0.95, 1.6, -1.2]} castShadow material={materials.lightWood}>
          <boxGeometry args={[1.1, 0.18, 0.36]} />
        </mesh>
        <mesh position={[0.85, 1.62, -1.2]} castShadow material={materials.steel}>
          <boxGeometry args={[0.85, 0.22, 0.32]} />
        </mesh>

        {/* Display axe resting on counter */}
        <group position={[1.15, 1.42, 1.38]} rotation={[0, 0.45, Math.PI / 2]}>
          <mesh castShadow material={materials.darkTimber}>
            <cylinderGeometry args={[0.03, 0.035, 0.85, 7]} />
          </mesh>
          <mesh position={[0, 0.34, 0.1]} castShadow material={materials.sawSteel}>
            <boxGeometry args={[0.05, 0.2, 0.24]} />
          </mesh>
        </group>

        {/* Animated 3D Kiosk Vendor NPC ("Beppe") behind the counter */}
        <group ref={npcTorsoRef} position={[-0.15, 0.28, 0.45]}>
          {/* Lower torso / legs */}
          <mesh position={[0, 0.45, 0]} castShadow material={materials.darkSteel}>
            <boxGeometry args={[0.48, 0.85, 0.28]} />
          </mesh>
          {/* Warm flannel shirt + forestry work vest */}
          <mesh position={[0, 1.18, 0]} castShadow material={materials.npcShirt}>
            <boxGeometry args={[0.54, 0.64, 0.3]} />
          </mesh>
          <mesh position={[0, 1.18, 0.01]} castShadow material={materials.npcVest}>
            <boxGeometry args={[0.57, 0.58, 0.32]} />
          </mesh>
          {/* Left resting arm */}
          <mesh position={[-0.36, 1.16, 0.08]} rotation={[-0.35, 0, 0]} castShadow material={materials.npcShirt}>
            <boxGeometry args={[0.16, 0.5, 0.16]} />
          </mesh>
          {/* Right waving arm */}
          <group ref={npcRightArmRef} position={[0.36, 1.42, 0]}>
            <mesh position={[0, -0.24, 0]} castShadow material={materials.npcShirt}>
              <boxGeometry args={[0.16, 0.48, 0.16]} />
            </mesh>
            <mesh position={[0, -0.52, 0]} castShadow material={materials.npcSkin}>
              <boxGeometry args={[0.13, 0.13, 0.13]} />
            </mesh>
          </group>
          {/* Head-tracking Vendor Head with Mustache & Visor Cap */}
          <group ref={npcHeadRef} position={[0, 1.69, 0]}>
            <mesh castShadow material={materials.npcSkin}>
              <boxGeometry args={[0.31, 0.31, 0.3]} />
            </mesh>
            {/* Eyes */}
            <mesh position={[-0.07, 0.03, 0.156]} material={materials.signDark}>
              <boxGeometry args={[0.04, 0.04, 0.015]} />
            </mesh>
            <mesh position={[0.07, 0.03, 0.156]} material={materials.signDark}>
              <boxGeometry args={[0.04, 0.04, 0.015]} />
            </mesh>
            {/* Friendly beard & mustache */}
            <mesh position={[0, -0.095, 0.154]} material={materials.npcBeard}>
              <boxGeometry args={[0.26, 0.12, 0.04]} />
            </mesh>
            {/* Forestry baseball cap + visor */}
            <mesh position={[0, 0.17, 0]} castShadow material={materials.npcCap}>
              <boxGeometry args={[0.34, 0.11, 0.33]} />
            </mesh>
            <mesh position={[0, 0.13, 0.21]} castShadow material={materials.npcCap}>
              <boxGeometry args={[0.32, 0.035, 0.16]} />
            </mesh>
          </group>

          {/* Golden Floating Exclamation Beacon above Peppino when Victory is Ready! */}
          {isVictoryReady && (
            <group ref={npcBeaconRef} position={[0, 2.48, 0]}>
              <mesh position={[0, 0.14, 0]} material={materials.floodlightGlow}>
                <boxGeometry args={[0.14, 0.42, 0.14]} />
              </mesh>
              <mesh position={[0, -0.18, 0]} material={materials.floodlightGlow}>
                <boxGeometry args={[0.14, 0.14, 0.14]} />
              </mesh>
            </group>
          )}
        </group>

        {[
          [-2.0, -1.55],
          [2.0, -1.55],
          [-2.0, 1.55],
          [2.0, 1.55],
        ].map(([px, pz], i) => (
          <mesh key={i} position={[px, 1.85, pz]} castShadow material={materials.darkTimber}>
            <boxGeometry args={[0.22, 3.25, 0.22]} />
          </mesh>
        ))}
        <mesh position={[0, 3.4, 1.55]} castShadow material={materials.darkTimber}>
          <boxGeometry args={[4.3, 0.22, 0.22]} />
        </mesh>

        <mesh
          position={[0, 3.48, 0.05]}
          rotation={[-0.16, 0, 0]}
          castShadow
          receiveShadow
          material={materials.kioskRoof}
        >
          <boxGeometry args={[5.0, 0.16, 4.5]} />
        </mesh>
        <mesh position={[0, 3.74, 2.24]} castShadow material={materials.darkTimber}>
          <boxGeometry args={[5.05, 0.22, 0.14]} />
        </mesh>

        <mesh position={[-1.4, 3.12, 1.55]} material={materials.steel}>
          <cylinderGeometry args={[0.025, 0.025, 0.35, 6]} />
        </mesh>
        <mesh position={[-1.4, 2.9, 1.55]} material={materials.lanternGlow}>
          <boxGeometry args={[0.22, 0.26, 0.22]} />
        </mesh>

        {/* Fully visible, centered UPGRADE signboard above the front fascia */}
        <group position={[0, 4.18, 2.26]}>
          <mesh castShadow material={materials.darkTimber}>
            <boxGeometry args={[3.35, 0.88, 0.16]} />
          </mesh>
          <mesh position={[0, 0, 0.085]} material={materials.signDark}>
            <boxGeometry args={[3.12, 0.68, 0.04]} />
          </mesh>
          <Text
            position={[0, 0.02, 0.12]}
            fontSize={0.4}
            color="#34d399"
            anchorX="center"
            anchorY="middle"
            fontWeight={800}
            letterSpacing={0.06}
          >
            UPGRADE
          </Text>
        </group>
      </group>

      {/* ================================================================
          5. STAZIONE CARBURANTE (IN COSTRUZIONE -> OPERATIVA CON HARVESTER)
         ================================================================ */}
      <group position={[FUEL_STATION_X, 0, FUEL_STATION_Z]}>
        {/* Concrete station pad */}
        <mesh position={[0, 0.06, 0]} receiveShadow material={materials.concrete}>
          <boxGeometry args={[6.4, 0.12, 5.6]} />
        </mesh>

        {!fuelStationUnlocked ? (
          /* STATE A: UNDER CONSTRUCTION (fences, materials, construction sign) */
          <group name="fuel-station-construction">
            {/* Perimeter orange/white construction barriers */}
            {[
              [0, 2.65, 0],
              [0, -2.65, 0],
              [-3.05, 0, Math.PI / 2],
              [3.05, 0, Math.PI / 2],
            ].map(([bx, bz, rot], idx) => (
              <group key={idx} position={[bx, 0, bz]} rotation={[0, rot, 0]}>
                <mesh position={[-1.4, 0.52, 0]} castShadow material={materials.darkSteel}>
                  <boxGeometry args={[0.1, 0.95, 0.1]} />
                </mesh>
                <mesh position={[1.4, 0.52, 0]} castShadow material={materials.darkSteel}>
                  <boxGeometry args={[0.1, 0.95, 0.1]} />
                </mesh>
                <mesh position={[0, 0.78, 0]} castShadow material={materials.hazardOrange}>
                  <boxGeometry args={[3.2, 0.22, 0.08]} />
                </mesh>
                <mesh position={[0, 0.44, 0]} castShadow material={materials.barrierWhite}>
                  <boxGeometry args={[3.2, 0.18, 0.08]} />
                </mesh>
              </group>
            ))}

            {/* Stacked construction materials (cement blocks & wood pallet) */}
            <mesh position={[-1.4, 0.36, -0.8]} castShadow material={materials.concrete}>
              <boxGeometry args={[1.3, 0.48, 1.0]} />
            </mesh>
            <mesh position={[1.2, 0.24, 0.9]} castShadow material={materials.plankWood}>
              <boxGeometry args={[1.6, 0.24, 1.2]} />
            </mesh>
            <mesh position={[-1.5, 0.35, 1.1]} castShadow material={materials.steel}>
              <cylinderGeometry args={[0.32, 0.32, 0.56, 12]} />
            </mesh>

            {/* Construction Notice Signboard */}
            <group position={[0, 0, 2.3]}>
              <mesh position={[-1.5, 1.15, 0]} castShadow material={materials.darkTimber}>
                <boxGeometry args={[0.14, 2.3, 0.14]} />
              </mesh>
              <mesh position={[1.5, 1.15, 0]} castShadow material={materials.darkTimber}>
                <boxGeometry args={[0.14, 2.3, 0.14]} />
              </mesh>
              <mesh position={[0, 1.95, 0]} castShadow material={materials.signDark}>
                <boxGeometry args={[3.8, 1.1, 0.14]} />
              </mesh>
              <Text
                position={[0, 2.18, 0.09]}
                fontSize={0.23}
                color="#fbbf24"
                anchorX="center"
                anchorY="middle"
                fontWeight={800}
              >
                STAZIONE CARBURANTE
              </Text>
              <Text
                position={[0, 1.88, 0.09]}
                fontSize={0.18}
                color="#f87171"
                anchorX="center"
                anchorY="middle"
                fontWeight={700}
              >
                IN COSTRUZIONE
              </Text>
              <Text
                position={[0, 1.62, 0.09]}
                fontSize={0.135}
                color="#cbd5e1"
                anchorX="center"
                anchorY="middle"
              >
                (Sblocca con Camion o Harvester)
              </Text>
            </group>
          </group>
        ) : (
          /* STATE B: OPERATIONAL FUEL STATION (Canopy, PBR Pump, Hose & Refuel Bay) */
          <group name="fuel-station-operational">
            {/* Painted yellow parking bay guide lines */}
            <mesh position={[0.6, 0.125, -2.3]} receiveShadow material={materials.hazardOrange}>
              <boxGeometry args={[4.4, 0.02, 0.2]} />
            </mesh>
            <mesh position={[0.6, 0.125, 2.3]} receiveShadow material={materials.hazardOrange}>
              <boxGeometry args={[4.4, 0.02, 0.2]} />
            </mesh>

            {/* Steel Canopy Columns & Overhead Roof */}
            <mesh position={[-2.4, 2.0, -2.2]} castShadow material={materials.darkSteel}>
              <boxGeometry args={[0.26, 4.0, 0.26]} />
            </mesh>
            <mesh position={[-2.4, 2.0, 2.2]} castShadow material={materials.darkSteel}>
              <boxGeometry args={[0.26, 4.0, 0.26]} />
            </mesh>
            <mesh position={[-0.2, 4.05, 0]} castShadow receiveShadow material={materials.corrugatedRoof}>
              <boxGeometry args={[5.8, 0.24, 5.4]} />
            </mesh>
            <mesh position={[2.68, 4.05, 0]} material={materials.hazardOrange}>
              <boxGeometry args={[0.12, 0.34, 5.46]} />
            </mesh>
            <Text
              position={[2.76, 4.05, 0]}
              rotation={[0, Math.PI / 2, 0]}
              fontSize={0.3}
              color="#1e293b"
              anchorX="center"
              anchorY="middle"
              fontWeight={800}
            >
              CARBURANTE [E]
            </Text>

            {/* Fuel Pump Island + PBR Dispenser + Holster Socket (Dynamic Hose & Nozzle in FuelStationPump) */}
            <group position={[-2.4, 0.12, 0]}>
              <mesh position={[0, 0.1, 0]} castShadow receiveShadow material={materials.concrete}>
                <boxGeometry args={[1.35, 0.2, 2.7]} />
              </mesh>
              {/* Main red/dark fuel dispenser housing */}
              <mesh position={[0, 1.05, 0]} castShadow material={materials.pumpRed}>
                <boxGeometry args={[0.78, 1.75, 0.92]} />
              </mesh>
              <mesh position={[0.02, 1.48, 0]} material={materials.signDark}>
                <boxGeometry args={[0.8, 0.52, 0.72]} />
              </mesh>
              {/* Dark recessed digital meter screen bezel (live Text rendered by FuelStationPump) */}
              <mesh position={[0.425, 1.48, 0]} material={materials.signDark}>
                <boxGeometry args={[0.02, 0.36, 0.58]} />
              </mesh>
              {/* Side nozzle holster boot + upper hose outlet swivel */}
              <mesh position={[0.41, 1.12, 0.38]} material={materials.darkSteel}>
                <boxGeometry args={[0.12, 0.28, 0.14]} />
              </mesh>
              <mesh position={[0.41, 1.54, 0.38]} rotation={[0, 0, Math.PI / 2]} material={materials.steel}>
                <cylinderGeometry args={[0.045, 0.045, 0.1, 10]} />
              </mesh>
              {/* Reserve Jerrycan Rack beside pump */}
              <mesh position={[0, 0.42, -0.88]} castShadow material={materials.pumpRed}>
                <boxGeometry args={[0.32, 0.44, 0.22]} />
              </mesh>
              <mesh position={[0, 0.42, 0.88]} castShadow material={materials.pumpRed}>
                <boxGeometry args={[0.32, 0.44, 0.22]} />
              </mesh>
            </group>

            {/* === CUMULATIVE AESTHETIC UPGRADES: STAZIONE CARBURANTE (Lv. 1..3) === */}
            {fuelStationStyleLevel >= 1 && (
              <group name="fuel-station-style-lv1">
                {/* Dark asphalt paving overlay + crisp bumper bollards */}
                <mesh position={[0.2, 0.125, 0]} receiveShadow material={materials.asphaltDark}>
                  <boxGeometry args={[6.9, 0.03, 6.0]} />
                </mesh>
                {[
                  [-2.4, -1.65],
                  [-2.4, 1.65],
                  [2.9, -2.4],
                  [2.9, 2.4],
                ].map(([bx, bz], bi) => (
                  <mesh key={bi} position={[bx, 0.46, bz]} castShadow material={materials.hazardOrange}>
                    <cylinderGeometry args={[0.12, 0.14, 0.85, 12]} />
                  </mesh>
                ))}
              </group>
            )}

            {fuelStationStyleLevel >= 2 && (
              <group name="fuel-station-style-lv2">
                {/* Recessed LED Canopy Downlights + High Illuminated Header + Organized Tool Cabinet */}
                {[
                  [0.2, -1.1],
                  [0.2, 1.1],
                  [1.6, 0],
                ].map(([lx, lz], li) => (
                  <mesh key={li} position={[lx, 3.91, lz]} material={materials.floodlightGlow}>
                    <boxGeometry args={[0.85, 0.04, 0.55]} />
                  </mesh>
                ))}
                <mesh position={[-2.4, 1.1, -2.75]} castShadow material={materials.darkSteel}>
                  <boxGeometry args={[1.1, 1.9, 0.55]} />
                </mesh>
                <mesh position={[-0.2, 4.42, 0]} material={materials.lanternGlow}>
                  <boxGeometry args={[5.9, 0.14, 5.5]} />
                </mesh>
              </group>
            )}

            {fuelStationStyleLevel >= 3 && (
              <group name="fuel-station-style-lv3">
                {/* Secondary Decorative Dispenser Column + Tall Roadside Price Totem */}
                <group position={[-2.4, 0.12, -1.95]}>
                  <mesh position={[0, 0.92, 0]} castShadow material={materials.pumpRed}>
                    <boxGeometry args={[0.64, 1.55, 0.72]} />
                  </mesh>
                  <mesh position={[0.34, 1.32, 0]} material={materials.pumpScreen}>
                    <boxGeometry args={[0.02, 0.32, 0.46]} />
                  </mesh>
                </group>
                {/* Tall Illuminated Fuel Price Totem */}
                <group position={[3.65, 0, 2.85]}>
                  <mesh position={[0, 2.6, 0]} castShadow material={materials.darkSteel}>
                    <boxGeometry args={[1.15, 5.2, 0.34]} />
                  </mesh>
                  <mesh position={[0, 4.6, 0.18]} material={materials.hazardOrange}>
                    <boxGeometry args={[1.02, 0.65, 0.04]} />
                  </mesh>
                  <Text
                    position={[0, 4.6, 0.22]}
                    fontSize={0.22}
                    color="#0f172a"
                    anchorX="center"
                    anchorY="middle"
                    fontWeight={800}
                  >
                    FUEL VIP
                  </Text>
                  <Text
                    position={[0, 3.65, 0.2]}
                    fontSize={0.2}
                    color="#34d399"
                    anchorX="center"
                    anchorY="middle"
                    fontWeight={800}
                  >
                    {'DIESEL $1.15'}
                  </Text>
                  <Text
                    position={[0, 3.1, 0.2]}
                    fontSize={0.2}
                    color="#fbbf24"
                    anchorX="center"
                    anchorY="middle"
                    fontWeight={800}
                  >
                    {'TANICA $85'}
                  </Text>
                </group>
              </group>
            )}
          </group>
        )}
      </group>

      {/* Dynamic 3D Fuel Station Hose, Nozzle, Target Rings & Pouring Droplets */}
      <FuelStationPump unlocked={fuelStationUnlocked} />
    </group>
  );
}
