import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { TruckModel } from '../assets/toolAndMachineMeshes';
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
} from '../config/constants';
import { isActionHeld, isKeyCodeMatch } from '../config/keybindings';
import { getTruckSpec } from '../config/upgrades';
import { audioEngine } from '../engine/audioEngine';
import { resolveVehicleTreeCollisions, STATIC_BOX_COLLIDERS } from '../engine/collisionSystem';
import { getForestData } from '../engine/forestData';
import { getTerrainHeight, sampleVehicleTerrainPose } from '../engine/terrainMath';
import { spawnFlyingLog, worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

const MAX_TRUCK_VISUAL = 80;
const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _truckPose = { y: 0, pitch: 0, roll: 0, forwardSlope: 0 };

export function ForestTruck() {
  const { camera, gl } = useThree();
  const forest = useMemo(() => getForestData(), []);
  const assets = useMemo(() => getTreeAssets(), []);
  const truckLevel = useGameStore((s) => s.truckLevel);

  const rootRef = useRef<THREE.Group>(null);
  const cargoMeshRef = useRef<THREE.InstancedMesh>(null);
  const wheelSteerRefs = useRef<Array<THREE.Group | null>>([]);
  const wheelSpinRefs = useRef<Array<THREE.Group | null>>([]);
  const steerAngleRef = useRef(0);
  const wheelSpinRef = useRef(0);
  const velForwardRef = useRef(0);
  const smoothYRef = useRef<number | null>(null);
  const smoothPitchRef = useRef(0);
  const smoothRollRef = useRef(0);

  const keysRef = useRef<Set<string>>(new Set());
  const rightDragRef = useRef(false);
  const camYawOffsetRef = useRef(0);
  const camPitchRef = useRef(0.32);
  const camDistRef = useRef(14.5);
  const offloadTimerRef = useRef(0);
  const fuelBurnAccumRef = useRef(0);
  const lastInFuelZoneRef = useRef(false);

  useEffect(() => {
    worldSim.truckSpawned = truckLevel > 0;
    return () => {
      worldSim.truckSpawned = false;
    };
  }, [truckLevel]);

  useLayoutEffect(() => {
    const mesh = cargoMeshRef.current;
    if (!mesh) return;
    const c = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_TRUCK_VISUAL; i++) {
      mesh.setMatrixAt(i, _zeroMatrix);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
  }, [truckLevel]);

  useEffect(() => {
    if (truckLevel <= 0) return;
    const canvas = gl.domElement;

    const clearInputs = () => {
      keysRef.current.clear();
      rightDragRef.current = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const s = useGameStore.getState();
      if (!s.inTruck || s.settingsOpen || s.upgradeModalOpen || s.legalModalOpen) return;
      const kb = s.keybindings;

      if (isKeyCodeMatch(e.code, kb.vehicleToggle) && !e.repeat) {
        e.stopImmediatePropagation();
        clearInputs();
        const exitX = worldSim.truckPos.x - Math.cos(worldSim.truckYaw) * 3.1;
        const exitZ = worldSim.truckPos.z + Math.sin(worldSim.truckYaw) * 3.1;
        worldSim.playerPos.set(exitX, getTerrainHeight(exitX, exitZ), exitZ);
        s.setInTruck(false);
        audioEngine.updateHarvesterEngine(false, 0, false);
        return;
      }

      if (isKeyCodeMatch(e.code, kb.loadTruck) && !e.repeat) {
        s.useJerrycan();
        return;
      }

      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);

    const onMouseDown = (e: MouseEvent) => {
      const s = useGameStore.getState();
      if (!s.inTruck || s.settingsOpen || s.upgradeModalOpen || s.legalModalOpen) return;
      if (e.target === canvas && (e.button === 2 || e.button === 1)) {
        rightDragRef.current = true;
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2 || e.button === 1) rightDragRef.current = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      const s = useGameStore.getState();
      if (!s.inTruck || !rightDragRef.current) return;
      camYawOffsetRef.current -= e.movementX * 0.0045;
      camPitchRef.current = Math.max(0.14, Math.min(1.05, camPitchRef.current + e.movementY * 0.0038));
    };
    const onWheel = (e: WheelEvent) => {
      const s = useGameStore.getState();
      if (!s.inTruck || s.settingsOpen || s.upgradeModalOpen || s.legalModalOpen) return;
      camDistRef.current = Math.max(8.5, Math.min(26.0, camDistRef.current + e.deltaY * 0.01));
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
  }, [gl, truckLevel]);

  useFrame((_, rawDelta) => {
    if (truckLevel <= 0) return;
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    const spec = getTruckSpec(store.truckLevel);
    const driving =
      store.inTruck && !store.settingsOpen && !store.upgradeModalOpen && !store.legalModalOpen;
    const keys = keysRef.current;

    if (!driving) {
      keys.clear();
      rightDragRef.current = false;
      velForwardRef.current *= Math.max(0, 1 - dt * 6);
    }

    const frontWheelZ = truckLevel === 1 ? 1.55 : truckLevel === 2 ? 1.85 : 2.2;
    const rearWheelZ = truckLevel === 1 ? -1.35 : truckLevel === 2 ? -1.98 : -2.8;

    // Sample current 4-wheel terrain contact before moving so slope gravity affects driving dynamics
    sampleVehicleTerrainPose(
      worldSim.truckPos.x,
      worldSim.truckPos.z,
      worldSim.truckYaw,
      1.12,
      frontWheelZ,
      rearWheelZ,
      _truckPose
    );

    if (driving) {
      const kb = store.keybindings;
      let fwd = 0;
      let turn = 0;
      if (isActionHeld(keys, kb.moveForward) || keys.has('ArrowUp')) fwd += 1;
      if (isActionHeld(keys, kb.moveBack) || keys.has('ArrowDown')) fwd -= 0.72;
      if (isActionHeld(keys, kb.moveLeft) || keys.has('ArrowLeft')) turn += 1;
      if (isActionHeld(keys, kb.moveRight) || keys.has('ArrowRight')) turn -= 1;
      if (keys.has('KeyQ')) camYawOffsetRef.current += dt * 1.8;
      if (keys.has('KeyE')) camYawOffsetRef.current -= dt * 1.8;

      const hasFuel = store.truckFuel > 0.05;
      const turbo = hasFuel && isActionHeld(keys, kb.sprint);
      const maxSpeed = spec.driveSpeed * (hasFuel ? (turbo ? 1.35 : 1.0) : 0.18);

      // Realistic uphill load resistance & downhill gravity coasting
      const cargoLoadRatio = Math.min(1, store.truckCargo.length / Math.max(10, spec.maxWeight * 0.7));
      const slopeGravity = -_truckPose.forwardSlope * (10.5 + cargoLoadRatio * 3.5);
      const uphillFactor =
        _truckPose.forwardSlope > 0.04
          ? Math.max(0.62, 1 - _truckPose.forwardSlope * (0.95 + cargoLoadRatio * 0.45))
          : 1.0;

      if (Math.abs(fwd) > 0.02) {
        const targetVel = fwd * maxSpeed * uphillFactor + Math.max(0, slopeGravity * 0.28);
        velForwardRef.current += (targetVel - velForwardRef.current) * Math.min(1, dt * 6.5);
      } else {
        // Coasting: apply downhill gravity roll + gentle rolling resistance
        velForwardRef.current += slopeGravity * dt;
        const coastDrag = Math.abs(_truckPose.forwardSlope) > 0.04 ? 1.6 : 4.2;
        velForwardRef.current *= Math.max(0, 1 - dt * coastDrag);
        if (Math.abs(velForwardRef.current) < 0.06 && Math.abs(_truckPose.forwardSlope) < 0.04) {
          velForwardRef.current = 0;
        }
      }
      velForwardRef.current = Math.max(
        -maxSpeed * 0.78,
        Math.min(maxSpeed * 1.28, velForwardRef.current)
      );

      // Steering works smoothly when moving (and gently at standstill)
      const moveVel = velForwardRef.current;
      const steerFactor = Math.abs(moveVel) > 0.25 ? (moveVel >= 0 ? 1 : -1) : 0.45;
      worldSim.truckYaw += turn * (hasFuel ? 2.0 : 0.95) * steerFactor * dt;

      // Animate front-wheel steering & all-wheel rolling rotation (zero useState!)
      const targetSteer = turn * 0.42;
      steerAngleRef.current += (targetSteer - steerAngleRef.current) * Math.min(1, dt * 11);
      wheelSpinRef.current += (moveVel / 0.48) * dt;
      for (let i = 0; i < 2; i++) {
        const st = wheelSteerRefs.current[i];
        if (st) st.rotation.y = steerAngleRef.current;
      }
      for (let i = 0; i < wheelSpinRefs.current.length; i++) {
        const sp = wheelSpinRefs.current[i];
        if (sp) sp.rotation.x = wheelSpinRef.current;
      }

      const sinY = Math.sin(worldSim.truckYaw);
      const cosY = Math.cos(worldSim.truckYaw);
      const stepX = sinY * moveVel * dt;
      const stepZ = cosY * moveVel * dt;

      // Clean structure collision ONLY — deliberately ignores stumps while driving!
      const checkBlocked = (tx: number, tz: number) => {
        for (let i = 0; i < STATIC_BOX_COLLIDERS.length; i++) {
          const b = STATIC_BOX_COLLIDERS[i];
          if (Math.abs(tx - b.cx) < b.hx + 1.35 && Math.abs(tz - b.cz) < b.hz + 1.35) {
            return true;
          }
        }
        if (
          Math.abs(tx - (FUEL_STATION_X - 2.4)) < 2.0 &&
          Math.abs(tz - FUEL_STATION_Z) < 2.2
        ) {
          return true;
        }
        return false;
      };

      const bound = HALF_WORLD - 6.0;
      let hitEdge = false;
      const rawX = worldSim.truckPos.x + stepX;
      const rawZ = worldSim.truckPos.z + stepZ;
      if (Math.abs(rawX) >= bound || Math.abs(rawZ) >= bound) {
        hitEdge = true;
      }
      const tryX = Math.max(-bound, Math.min(bound, rawX));
      if (!checkBlocked(tryX, worldSim.truckPos.z)) worldSim.truckPos.x = tryX;
      const tryZ = Math.max(-bound, Math.min(bound, rawZ));
      if (!checkBlocked(worldSim.truckPos.x, tryZ)) worldSim.truckPos.z = tryZ;

      // Solid collision against STANDING ALIVE trees (while deliberately passing over stumps!)
      resolveVehicleTreeCollisions(worldSim.truckPos, 1.55, forest);

      if (hitEdge) {
        store.triggerEdgeMeme();
      }

      worldSim.playerPos.copy(worldSim.truckPos);
      worldSim.playerYaw = worldSim.truckYaw;
      audioEngine.updateHarvesterEngine(
        true,
        Math.abs(fwd) * (hasFuel ? (turbo ? 1.2 : 0.8) : 0.15),
        false
      );

      // Fuel consumption while driving (quantized 0.5L updates -> zero per-frame React renders)
      const burnRate = spec.fuelBurnRate * Math.abs(fwd) * (turbo ? 1.55 : 1.0);
      if (burnRate > 0 && hasFuel) {
        fuelBurnAccumRef.current += burnRate * dt;
        if (fuelBurnAccumRef.current >= 0.5) {
          const toBurn = fuelBurnAccumRef.current;
          fuelBurnAccumRef.current = 0;
          store.consumeTruckFuel(toBurn);
        }
      }

      // Fuel Station bay detection (step out with vehicleToggle key to grab the physical pump nozzle!)
      const inFuelBay =
        Math.abs(worldSim.truckPos.x - FUEL_STATION_X) <= FUEL_ZONE_HALF_W &&
        Math.abs(worldSim.truckPos.z - FUEL_STATION_Z) <= FUEL_ZONE_HALF_D;

      if (inFuelBay !== lastInFuelZoneRef.current) {
        lastInFuelZoneRef.current = inFuelBay;
        store.setInFuelZone(inFuelBay);
      }

      // Smooth 3rd-person follow camera behind Truck
      const totalYaw = worldSim.truckYaw + Math.PI + camYawOffsetRef.current;
      const horiz = Math.cos(camPitchRef.current) * camDistRef.current;
      const camX = worldSim.truckPos.x + Math.sin(totalYaw) * horiz;
      const camZ = worldSim.truckPos.z + Math.cos(totalYaw) * horiz;
      let camY = worldSim.truckPos.y + 3.0 + Math.sin(camPitchRef.current) * camDistRef.current;
      const floorY = getTerrainHeight(camX, camZ) + 1.5;
      if (camY < floorY) camY = floorY;

      const lerp = Math.min(1, dt * 10);
      camera.position.x += (camX - camera.position.x) * lerp;
      camera.position.y += (camY - camera.position.y) * lerp;
      camera.position.z += (camZ - camera.position.z) * lerp;
      _lookTarget.set(worldSim.truckPos.x, worldSim.truckPos.y + 1.9, worldSim.truckPos.z);
      camera.lookAt(_lookTarget);
    }

    // 4-point terrain alignment (height, pitch & roll) with smooth suspension damping
    const tx = worldSim.truckPos.x;
    const tz = worldSim.truckPos.z;
    sampleVehicleTerrainPose(tx, tz, worldSim.truckYaw, 1.12, frontWheelZ, rearWheelZ, _truckPose);

    const alignLerp = Math.min(1, dt * 11);
    if (smoothYRef.current === null) {
      smoothYRef.current = _truckPose.y;
      smoothPitchRef.current = _truckPose.pitch;
      smoothRollRef.current = _truckPose.roll;
    } else {
      smoothYRef.current += (_truckPose.y - smoothYRef.current) * alignLerp;
      smoothPitchRef.current += (_truckPose.pitch - smoothPitchRef.current) * alignLerp;
      smoothRollRef.current += (_truckPose.roll - smoothRollRef.current) * alignLerp;
    }

    const ty = smoothYRef.current;
    worldSim.truckPos.y = ty;

    if (rootRef.current) {
      rootRef.current.position.set(tx, ty, tz);
      rootRef.current.rotation.order = 'YXZ';
      rootRef.current.rotation.set(smoothPitchRef.current, worldSim.truckYaw, smoothRollRef.current);
    }

    // Rapid Drop-Off Zone unloading onto Sawmill conveyor
    const inDropoff =
      Math.abs(tx - DROPOFF_CENTER_X) <= DROPOFF_HALF_W + 2.4 &&
      Math.abs(tz - DROPOFF_CENTER_Z) <= DROPOFF_HALF_D + 2.4;
    if (driving) {
      worldSim.inDropoffZone = inDropoff;
    }

    if (inDropoff && store.truckCargo.length > 0) {
      offloadTimerRef.current -= dt;
      if (offloadTimerRef.current <= 0) {
        offloadTimerRef.current = 0.06;
        const popped = store.popTruckLog();
        if (popped !== null) {
          spawnFlyingLog(
            popped,
            tx,
            ty + 1.9,
            tz,
            SAWMILL_INTAKE_POS[0],
            SAWMILL_INTAKE_POS[1],
            SAWMILL_INTAKE_POS[2],
            worldSim.truckYaw
          );
        }
      }
    }

    // Render stacked logs in flatbed (InstancedMesh)
    const cargoMesh = cargoMeshRef.current;
    if (cargoMesh) {
      const cargo = useGameStore.getState().truckCargo;
      const cols = 4;
      const bedZ = truckLevel === 1 ? -0.75 : truckLevel === 2 ? -0.95 : -1.2;
      for (let i = 0; i < MAX_TRUCK_VISUAL; i++) {
        if (i < cargo.length) {
          const sp = cargo[i];
          const [sx, sy, sz] = LOG_SCALES[sp];
          const row = Math.floor(i / cols);
          const col = i % cols;
          const xOff = (col - 1.5) * 0.44;
          const yOff = 1.2 + Math.min(7, row) * 0.24;
          const zOff = bedZ + ((row % 2) - 0.5) * 0.14;

          _pos.set(xOff, yOff, zOff);
          _euler.set(0, Math.PI * 0.5, 0);
          _quat.setFromEuler(_euler);
          _scale.set(sx * 0.72, sy * 0.72, sz * 0.72);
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

  if (truckLevel <= 0) return null;

  return (
    <group ref={rootRef} name="forest-truck">
      <TruckModel
        tier={(truckLevel === 1 ? 1 : truckLevel === 2 ? 2 : 3) as 1 | 2 | 3}
        wheelSteerRefs={wheelSteerRefs}
        wheelSpinRefs={wheelSpinRefs}
      />
      <instancedMesh
        ref={cargoMeshRef}
        args={[assets.logGeometry, assets.stumpAndLogMaterial, MAX_TRUCK_VISUAL]}
        castShadow
      />
    </group>
  );
}
