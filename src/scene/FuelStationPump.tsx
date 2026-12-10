import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FuelNozzleModel } from '../assets/toolAndMachineMeshes';
import {
  FUEL_STATION_X,
  FUEL_STATION_Z,
  HARVESTER_MAX_FUEL,
  PUMP_COST_PER_LITER,
} from '../config/constants';
import { getTruckSpec } from '../config/upgrades';
import { audioEngine } from '../engine/audioEngine';
import { getTerrainHeight } from '../engine/terrainMath';
import {
  getHarvesterFuelPortWorld,
  getTruckFuelPortWorld,
  HOSE_ANCHOR_POS,
  HOSE_HOLSTER_POS,
  MAX_HOSE_LENGTH,
  worldSim,
} from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

const HOSE_SEGMENTS = 24;
const HOSE_RADIAL = 8;
const HOSE_RADIUS = 0.032;
const MAX_FUEL_DROPS = 18;

const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _cur = new THREE.Vector3();
const _next = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _binormal = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _portPos = new THREE.Vector3();
const _pumpTipPos = new THREE.Vector3();
const _pumpTargetPos = new THREE.Vector3();

function createDynamicHoseGeometry(): THREE.BufferGeometry {
  const ringCount = HOSE_SEGMENTS + 1;
  const vertsPerRing = HOSE_RADIAL + 1;
  const vertCount = ringCount * vertsPerRing;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  for (let i = 0; i < HOSE_SEGMENTS; i++) {
    for (let j = 0; j < HOSE_RADIAL; j++) {
      const a = i * vertsPerRing + j;
      const b = (i + 1) * vertsPerRing + j;
      const c = (i + 1) * vertsPerRing + (j + 1);
      const d = i * vertsPerRing + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

function updateHoseGeometry(
  geo: THREE.BufferGeometry,
  start: THREE.Vector3,
  end: THREE.Vector3
): void {
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
  const posArr = posAttr.array as Float32Array;
  const normArr = normAttr.array as Float32Array;

  const dist = start.distanceTo(end);
  const slack = Math.min(1.15, Math.max(0.08, (MAX_HOSE_LENGTH - dist) * 0.2));
  const vertsPerRing = HOSE_RADIAL + 1;

  for (let i = 0; i <= HOSE_SEGMENTS; i++) {
    const t = i / HOSE_SEGMENTS;
    const tNext = Math.min(1, (i + 0.5) / HOSE_SEGMENTS);

    _cur.lerpVectors(start, end, t);
    _cur.y -= Math.sin(Math.PI * t) * slack;
    const minY = getTerrainHeight(_cur.x, _cur.z) + 0.05;
    if (_cur.y < minY) _cur.y = minY;

    if (i < HOSE_SEGMENTS) {
      _next.lerpVectors(start, end, tNext);
      _next.y -= Math.sin(Math.PI * tNext) * slack;
      const minYNext = getTerrainHeight(_next.x, _next.z) + 0.05;
      if (_next.y < minYNext) _next.y = minYNext;
      _tangent.subVectors(_next, _cur).normalize();
    }
    if (_tangent.lengthSq() < 0.0001) {
      _tangent.set(0, -1, 0);
    }

    // Build stable orthonormal ring frame
    if (Math.abs(_tangent.dot(_up)) > 0.96) {
      _normal.set(1, 0, 0).cross(_tangent).normalize();
    } else {
      _normal.copy(_up).cross(_tangent).normalize();
    }
    _binormal.crossVectors(_tangent, _normal).normalize();

    for (let j = 0; j <= HOSE_RADIAL; j++) {
      const theta = (j / HOSE_RADIAL) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const nx = _normal.x * cosT + _binormal.x * sinT;
      const ny = _normal.y * cosT + _binormal.y * sinT;
      const nz = _normal.z * cosT + _binormal.z * sinT;

      const idx = (i * vertsPerRing + j) * 3;
      posArr[idx] = _cur.x + nx * HOSE_RADIUS;
      posArr[idx + 1] = _cur.y + ny * HOSE_RADIUS;
      posArr[idx + 2] = _cur.z + nz * HOSE_RADIUS;

      normArr[idx] = nx;
      normArr[idx + 1] = ny;
      normArr[idx + 2] = nz;
    }
  }

  posAttr.needsUpdate = true;
  normAttr.needsUpdate = true;
}

export function FuelStationPump({ unlocked }: { unlocked: boolean }) {
  const pumpNozzleState = useGameStore((s) => s.pumpNozzleState);
  const pumpSessionLiters = useGameStore((s) => s.pumpSessionLiters);
  const pumpSessionCost = useGameStore((s) => s.pumpSessionCost);

  const hoseMeshRef = useRef<THREE.Mesh>(null);
  const insertedNozzleRef = useRef<THREE.Group>(null);
  const truckRingRef = useRef<THREE.Mesh>(null);
  const harvesterRingRef = useRef<THREE.Mesh>(null);
  const dropsMeshRef = useRef<THREE.InstancedMesh>(null);

  const pumpTickRef = useRef(0);
  const shutoffTriggeredRef = useRef(false);
  const lastNozzleStateRef = useRef(pumpNozzleState);

  const hoseGeo = useMemo(() => createDynamicHoseGeometry(), []);
  const dropGeo = useMemo(() => new THREE.SphereGeometry(0.028, 6, 6), []);
  const ringGeo = useMemo(() => new THREE.TorusGeometry(0.24, 0.03, 8, 24), []);

  const mats = useMemo(
    () => ({
      hoseMat: new THREE.MeshStandardMaterial({
        color: '#181c22',
        roughness: 0.9,
        metalness: 0.05,
        envMapIntensity: 0.2,
      }),
      dropMat: new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#d97706',
        emissiveIntensity: 0.45,
        roughness: 0.35,
        metalness: 0.05,
      }),
      targetRingMat: new THREE.MeshStandardMaterial({
        color: '#34d399',
        emissive: '#10b981',
        emissiveIntensity: 1.1,
        roughness: 0.35,
        metalness: 0.0,
        transparent: true,
        opacity: 0.9,
      }),
    }),
    []
  );

  useEffect(() => {
    return () => {
      hoseGeo.dispose();
      dropGeo.dispose();
      ringGeo.dispose();
      mats.hoseMat.dispose();
      mats.dropMat.dispose();
      mats.targetRingMat.dispose();
    };
  }, [hoseGeo, dropGeo, ringGeo, mats]);

  useLayoutEffect(() => {
    if (hoseMeshRef.current) {
      hoseMeshRef.current.frustumCulled = false;
    }
    const drops = dropsMeshRef.current;
    if (drops) {
      for (let i = 0; i < MAX_FUEL_DROPS; i++) {
        drops.setMatrixAt(i, _zeroMatrix);
      }
      drops.instanceMatrix.needsUpdate = true;
      drops.frustumCulled = false;
    }
  }, [unlocked]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const s = useGameStore.getState();
    const elapsed = state.clock.elapsedTime;

    if (s.pumpNozzleState !== lastNozzleStateRef.current) {
      lastNozzleStateRef.current = s.pumpNozzleState;
      shutoffTriggeredRef.current = false;
      pumpTickRef.current = 0;
    }

    // 1. Update Fuel Station Hose & Inserted Nozzle (when station is unlocked)
    let pumpStreamActive = false;
    if (unlocked) {
      const insertedGrp = insertedNozzleRef.current;
      let isPumpingNow = false;

      if (s.pumpNozzleState === 'holstered') {
        if (insertedGrp) insertedGrp.visible = false;
        _p1.set(HOSE_HOLSTER_POS.x + 0.02, HOSE_HOLSTER_POS.y - 0.14, HOSE_HOLSTER_POS.z);
        worldSim.nozzleWorldPos.copy(_p1);
      } else if (s.pumpNozzleState === 'held') {
        if (insertedGrp) insertedGrp.visible = false;
        _p1.copy(worldSim.nozzleHandPos);
        worldSim.nozzleWorldPos.copy(_p1);
      } else if (s.pumpNozzleState === 'inserted_truck' && s.truckLevel > 0) {
        getTruckFuelPortWorld(_portPos);
        // Outward normal on left side of truck (-X local -> (-cosY, 0, sinY) world)
        const outX = -Math.cos(worldSim.truckYaw);
        const outZ = Math.sin(worldSim.truckYaw);

        if (insertedGrp) {
          insertedGrp.visible = true;
          insertedGrp.position.set(
            _portPos.x + outX * 0.28,
            _portPos.y + 0.06,
            _portPos.z + outZ * 0.28
          );
          // Point nozzle +Z inward toward the fuel filler cap
          insertedGrp.rotation.set(0.28, worldSim.truckYaw + Math.PI * 0.5, 0);
        }
        _p1.set(
          _portPos.x + outX * 0.44,
          _portPos.y - 0.08,
          _portPos.z + outZ * 0.44
        );
        worldSim.nozzleWorldPos.copy(_p1);

        // Auto-dispense fuel while inserted
        const maxFuel = getTruckSpec(s.truckLevel).maxFuel;
        if (s.truckFuel < maxFuel - 0.05) {
          if (s.money >= Math.ceil(1.5 * PUMP_COST_PER_LITER)) {
            isPumpingNow = true;
            pumpStreamActive = true;
            _pumpTipPos.set(_portPos.x + outX * 0.16, _portPos.y + 0.08, _portPos.z + outZ * 0.16);
            _pumpTargetPos.set(_portPos.x - outX * 0.05, _portPos.y - 0.03, _portPos.z - outZ * 0.05);
            pumpTickRef.current -= dt;
            if (pumpTickRef.current <= 0) {
              pumpTickRef.current = 0.12;
              const ok = s.refuelTruckAtPump(1.5);
              if (!ok && !shutoffTriggeredRef.current) {
                shutoffTriggeredRef.current = true;
                audioEngine.playNozzleClick();
              }
            }
          } else if (!shutoffTriggeredRef.current) {
            shutoffTriggeredRef.current = true;
            audioEngine.playNozzleClick();
            s.triggerFuelNotice('Fondi insufficienti per continuare il rifornimento');
          }
        } else if (!shutoffTriggeredRef.current) {
          shutoffTriggeredRef.current = true;
          audioEngine.playNozzleClick();
          s.triggerFuelNotice('Serbatoio Camion pieno al 100%! Premi E per estrarre la pistola');
        }
      } else if (s.pumpNozzleState === 'inserted_harvester' && s.harvesterLevel > 0) {
        getHarvesterFuelPortWorld(_portPos);
        const outX = -Math.cos(worldSim.harvesterYaw);
        const outZ = Math.sin(worldSim.harvesterYaw);

        if (insertedGrp) {
          insertedGrp.visible = true;
          insertedGrp.position.set(
            _portPos.x + outX * 0.28,
            _portPos.y + 0.06,
            _portPos.z + outZ * 0.28
          );
          insertedGrp.rotation.set(0.28, worldSim.harvesterYaw + Math.PI * 0.5, 0);
        }
        _p1.set(
          _portPos.x + outX * 0.44,
          _portPos.y - 0.08,
          _portPos.z + outZ * 0.44
        );
        worldSim.nozzleWorldPos.copy(_p1);

        if (s.harvesterFuel < HARVESTER_MAX_FUEL - 0.05) {
          if (s.money >= Math.ceil(1.5 * PUMP_COST_PER_LITER)) {
            isPumpingNow = true;
            pumpStreamActive = true;
            _pumpTipPos.set(_portPos.x + outX * 0.16, _portPos.y + 0.08, _portPos.z + outZ * 0.16);
            _pumpTargetPos.set(_portPos.x - outX * 0.05, _portPos.y - 0.03, _portPos.z - outZ * 0.05);
            pumpTickRef.current -= dt;
            if (pumpTickRef.current <= 0) {
              pumpTickRef.current = 0.12;
              const ok = s.refuelHarvesterAtPump(1.5);
              if (!ok && !shutoffTriggeredRef.current) {
                shutoffTriggeredRef.current = true;
                audioEngine.playNozzleClick();
              }
            }
          } else if (!shutoffTriggeredRef.current) {
            shutoffTriggeredRef.current = true;
            audioEngine.playNozzleClick();
            s.triggerFuelNotice('Fondi insufficienti per continuare il rifornimento');
          }
        } else if (!shutoffTriggeredRef.current) {
          shutoffTriggeredRef.current = true;
          audioEngine.playNozzleClick();
          s.triggerFuelNotice('Serbatoio Harvester pieno al 100%! Premi E per estrarre la pistola');
        }
      }

      // Modulate fuel pump audio (yield to jerrycan audio if player is pouring jerrycan)
      if (!worldSim.pouringJerrycan) {
        audioEngine.updateFuelPourAudio(isPumpingNow, 'pump', elapsed);
      }

      // Update dynamic 3D catenary hose geometry in-place
      _p0.copy(HOSE_ANCHOR_POS);
      updateHoseGeometry(hoseGeo, _p0, _p1);
    }

    // 2. Pulsing Fuel Port Highlight Rings when holding Nozzle or Jerrycan on foot
    const showFuelTargets =
      !s.inTruck &&
      !s.inHarvester &&
      (s.pumpNozzleState === 'held' ||
        (s.activeHotbarSlot === 2 && s.jerrycans > 0 && s.jerrycanFuel > 0.05));

    const pulseScale = 0.92 + Math.sin(elapsed * 6.5) * 0.12;

    if (truckRingRef.current) {
      if (showFuelTargets && s.truckLevel > 0) {
        getTruckFuelPortWorld(_portPos);
        const reachable =
          s.pumpNozzleState !== 'held' ||
          _portPos.distanceTo(HOSE_ANCHOR_POS) <= MAX_HOSE_LENGTH - 0.3;
        truckRingRef.current.visible = reachable;
        if (reachable) {
          const outX = -Math.cos(worldSim.truckYaw);
          const outZ = Math.sin(worldSim.truckYaw);
          truckRingRef.current.position.set(
            _portPos.x + outX * 0.12,
            _portPos.y,
            _portPos.z + outZ * 0.12
          );
          truckRingRef.current.rotation.set(0, worldSim.truckYaw + Math.PI * 0.5, 0);
          truckRingRef.current.scale.setScalar(pulseScale);
        }
      } else {
        truckRingRef.current.visible = false;
      }
    }

    if (harvesterRingRef.current) {
      if (showFuelTargets && s.harvesterLevel > 0) {
        getHarvesterFuelPortWorld(_portPos);
        const reachable =
          s.pumpNozzleState !== 'held' ||
          _portPos.distanceTo(HOSE_ANCHOR_POS) <= MAX_HOSE_LENGTH - 0.3;
        harvesterRingRef.current.visible = reachable;
        if (reachable) {
          const outX = -Math.cos(worldSim.harvesterYaw);
          const outZ = Math.sin(worldSim.harvesterYaw);
          harvesterRingRef.current.position.set(
            _portPos.x + outX * 0.12,
            _portPos.y,
            _portPos.z + outZ * 0.12
          );
          harvesterRingRef.current.rotation.set(0, worldSim.harvesterYaw + Math.PI * 0.5, 0);
          harvesterRingRef.current.scale.setScalar(pulseScale);
        }
      } else {
        harvesterRingRef.current.visible = false;
      }
    }

    // 3. Animated Fuel Stream & Droplets during Jerrycan Pouring OR Active Pump Dispensing (InstancedMesh)
    const drops = dropsMeshRef.current;
    if (drops) {
      if (worldSim.pouringJerrycan || pumpStreamActive) {
        const origin = worldSim.pouringJerrycan ? worldSim.pourOriginPos : _pumpTipPos;
        const target = worldSim.pouringJerrycan ? worldSim.pourTargetPos : _pumpTargetPos;
        const speed = pumpStreamActive ? 5.2 : 2.8;
        const spread = pumpStreamActive ? 0.022 : 0.014;

        for (let i = 0; i < MAX_FUEL_DROPS; i++) {
          const phase = (elapsed * speed + i / MAX_FUEL_DROPS) % 1;
          _pos.lerpVectors(origin, target, phase);
          if (worldSim.pouringJerrycan) {
            _pos.y += Math.sin(phase * Math.PI) * 0.08 - phase * phase * 0.06;
          } else {
            // Slight pressurized spray arc + splash ring near the tank neck
            _pos.y += Math.sin(phase * Math.PI) * 0.035;
          }
          _pos.x += Math.sin(elapsed * 22 + i * 2.1) * spread;
          _pos.z += Math.cos(elapsed * 19 + i * 1.7) * spread;
          _quat.identity();
          const dropScale = (pumpStreamActive ? 0.9 : 0.75) + Math.sin(phase * Math.PI) * 0.55;
          _scale.set(dropScale, dropScale * 1.45, dropScale);
          _mat.compose(_pos, _quat, _scale);
          drops.setMatrixAt(i, _mat);
        }
        drops.instanceMatrix.needsUpdate = true;
      } else {
        for (let i = 0; i < MAX_FUEL_DROPS; i++) {
          drops.setMatrixAt(i, _zeroMatrix);
        }
        drops.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const dispenserX = FUEL_STATION_X - 2.4;
  const statusLabel =
    pumpNozzleState === 'inserted_truck' || pumpNozzleState === 'inserted_harvester'
      ? 'EROGAZIONE'
      : pumpNozzleState === 'held'
        ? 'IN MANO'
        : 'PRONTA [E]';

  return (
    <group name="fuel-station-pump-system">
      {unlocked && (
        <>
          {/* Dynamic 3D Catenary Flexible Fuel Hose */}
          <mesh ref={hoseMeshRef} geometry={hoseGeo} material={mats.hoseMat} castShadow />

          {/* Holstered Nozzle mounted on dispenser side when not in hand or inserted */}
          {pumpNozzleState === 'holstered' && (
            <group
              position={[HOSE_HOLSTER_POS.x, HOSE_HOLSTER_POS.y, HOSE_HOLSTER_POS.z]}
              rotation={[-Math.PI * 0.42, 0, 0]}
            >
              <FuelNozzleModel scale={1.05} />
            </group>
          )}

          {/* Inserted Nozzle snapped into Truck or Harvester fuel filler port */}
          <group ref={insertedNozzleRef} visible={false}>
            <FuelNozzleModel scale={1.05} />
          </group>

          {/* Live Digital Dispenser Readout on the Pump Screen */}
          <group position={[dispenserX + 0.445, 1.6, FUEL_STATION_Z]} rotation={[0, Math.PI / 2, 0]}>
            <Text
              position={[0, 0.095, 0]}
              fontSize={0.072}
              color="#34d399"
              anchorX="center"
              anchorY="middle"
              fontWeight={800}
            >
              {`${pumpSessionLiters.toFixed(1)} L`}
            </Text>
            <Text
              position={[0, 0.005, 0]}
              fontSize={0.068}
              color="#fbbf24"
              anchorX="center"
              anchorY="middle"
              fontWeight={700}
            >
              {`$${pumpSessionCost}`}
            </Text>
            <Text
              position={[0, -0.088, 0]}
              fontSize={0.048}
              color="#cbd5e1"
              anchorX="center"
              anchorY="middle"
              fontWeight={700}
            >
              {statusLabel}
            </Text>
          </group>
        </>
      )}

      {/* Pulsing Target Rings on Vehicle Fuel Filler Ports */}
      <mesh
        ref={truckRingRef}
        geometry={ringGeo}
        material={mats.targetRingMat}
        visible={false}
      />
      <mesh
        ref={harvesterRingRef}
        geometry={ringGeo}
        material={mats.targetRingMat}
        visible={false}
      />

      {/* Animated Fuel Droplets Stream during Jerrycan Pouring (InstancedMesh) */}
      <instancedMesh
        ref={dropsMeshRef}
        args={[dropGeo, mats.dropMat, MAX_FUEL_DROPS]}
      />
    </group>
  );
}
