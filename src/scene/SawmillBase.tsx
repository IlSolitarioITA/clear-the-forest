import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { getTreeAssets } from '../assets/treeGeometries';
import {
  SAWMILL_CONVEYOR_END,
  SAWMILL_CONVEYOR_START,
  SPECIES_CONFIG,
} from '../config/constants';
import { MAX_FLYING_LOGS, worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';
import { LOG_SCALES, LOG_TINTS } from './FallingAndLogs';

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

const ROLLER_X_POSITIONS = [-2.2, -1.5, -0.8, -0.1, 0.6, 1.3, 2.0, 2.7] as const;

const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export function SawmillBase() {
  const assets = useMemo(() => getTreeAssets(), []);
  const sawBladeRef = useRef<THREE.Mesh>(null);
  const rollersGroupRef = useRef<THREE.Group>(null);
  const conveyorLogsRef = useRef<THREE.InstancedMesh>(null);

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
      rollerSteel: new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.44,
        metalness: 0.68,
        envMapIntensity: 0.35,
      }),
      sawSteel: new THREE.MeshStandardMaterial({
        color: '#dbe4ee',
        roughness: 0.3,
        metalness: 0.85,
        envMapIntensity: 0.48,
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
    };
  }, []);

  useLayoutEffect(() => {
    const mesh = conveyorLogsRef.current;
    if (!mesh) return;
    for (let i = 0; i < MAX_FLYING_LOGS; i++) {
      mesh.setMatrixAt(i, _zeroMatrix);
      mesh.setColorAt(i, _color.setHex(0xffffff));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
  }, []);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // 1. Animate logs arcing from drop-off pad onto the roller conveyor -> sliding into Sawmill
    const mesh = conveyorLogsRef.current;
    let activeOnConveyor = 0;

    if (mesh) {
      let visibleCount = 0;
      for (let i = 0; i < MAX_FLYING_LOGS; i++) {
        const slot = worldSim.flyingLogs[i];
        if (!slot.active) continue;

        if (slot.phase === 'arc') {
          slot.progress += dt * 2.9;
          if (slot.progress >= 1) {
            // Landed cleanly on the outer roller bed -> switch to conveyor slide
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
            const arcY = Math.sin(t * Math.PI) * 1.9;
            const x = slot.startX + (slot.endX - slot.startX) * t;
            const y = slot.startY + (slot.endY - slot.startY) * t + arcY;
            const z = slot.startZ + (slot.endZ - slot.startZ) * t;

            const [sx, sy, sz] = LOG_SCALES[slot.species];
            _pos.set(x, y, z);
            // Smoothly align log horizontally along conveyor X axis (rotY -> 0)
            _euler.set(t * Math.PI * 1.5, slot.rotY * (1 - t), 0);
            _quat.setFromEuler(_euler);
            _scale.set(sx * 0.88, sy * 0.88, sz * 0.88);
            _mat.compose(_pos, _quat, _scale);

            mesh.setMatrixAt(visibleCount, _mat);
            mesh.setColorAt(visibleCount, LOG_TINTS[slot.species]);
            visibleCount++;
            continue;
          }
        }

        // Phase 'conveyor': slide steadily along rotating rollers through the saw blade into the shed
        activeOnConveyor++;
        slot.progress += dt * 0.72;
        if (slot.progress >= 1) {
          slot.active = false;
          useGameStore.getState().addMoney(SPECIES_CONFIG[slot.species].woodValue);
          continue;
        }

        const t = slot.progress;
        const x = slot.startX + (slot.endX - slot.startX) * t;
        // Subtle saw-cut vibration while passing through the spinning circular blade (x ≈ -0.45)
        const nearBlade = Math.abs(x - -0.45) < 0.75;
        const vibY = nearBlade ? Math.sin(state.clock.elapsedTime * 55) * 0.025 : 0;
        const y = slot.startY + vibY;
        const z = slot.startZ;

        // Shrink smoothly at the very end as it enters the sawmill interior
        const endFade = t > 0.86 ? 1 - (t - 0.86) / 0.14 : 1;
        const [sx, sy, sz] = LOG_SCALES[slot.species];
        _pos.set(x, y, z);
        _euler.set(0, 0, 0);
        _quat.setFromEuler(_euler);
        _scale.set(sx * 0.88 * endFade, sy * 0.88 * endFade, sz * 0.88 * endFade);
        _mat.compose(_pos, _quat, _scale);

        mesh.setMatrixAt(visibleCount, _mat);
        mesh.setColorAt(visibleCount, LOG_TINTS[slot.species]);
        visibleCount++;
      }

      for (let j = visibleCount; j < MAX_FLYING_LOGS; j++) {
        mesh.setMatrixAt(j, _zeroMatrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    // 2. Spin circular saw blade & conveyor rollers (faster when processing logs)
    const processing =
      activeOnConveyor > 0 ||
      (worldSim.inDropoffZone && useGameStore.getState().carriedLogs.length > 0);

    if (sawBladeRef.current) {
      sawBladeRef.current.rotation.z += dt * (processing ? 22.0 : 8.5);
    }

    if (rollersGroupRef.current) {
      const rollerSpeed = processing ? 9.5 : 2.2;
      const children = rollersGroupRef.current.children;
      for (let i = 0; i < children.length; i++) {
        children[i].rotation.y += dt * rollerSpeed;
      }
    }

    // 3. Subtle pulse on drop-off zone frame when player is inside
    const pulse = worldSim.inDropoffZone
      ? 0.25 + Math.sin(state.clock.elapsedTime * 8) * 0.15
      : 0;
    materials.hazardOrange.emissive.setHex(0xd97706);
    materials.hazardOrange.emissiveIntensity = pulse;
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

      {/* Animated Logs InstancedMesh (Arc from drop-off -> Conveyor -> Sawmill interior) */}
      <instancedMesh
        ref={conveyorLogsRef}
        args={[assets.logGeometry, assets.stumpAndLogMaterial, MAX_FLYING_LOGS]}
        castShadow
        receiveShadow
      />

      {/* ================================================================
          1. SEGHERIA / CAPANNONE IN LEGNO E LAMIERA
         ================================================================ */}
      <group position={[-4.5, 0, -4.0]}>
        {/* Concrete foundation slab */}
        <mesh position={[0, 0.14, 0]} receiveShadow castShadow material={materials.concrete}>
          <boxGeometry args={[10.4, 0.28, 7.2]} />
        </mesh>

        {/* Back & side wooden plank walls */}
        <mesh position={[0, 2.25, -3.25]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[9.6, 4.0, 0.3]} />
        </mesh>
        <mesh position={[-4.65, 2.25, 0]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[0.3, 4.0, 6.4]} />
        </mesh>
        {/* Partial right wall leaving wide clean intake opening for the conveyor */}
        <mesh position={[4.65, 2.25, -1.75]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[0.3, 4.0, 2.9]} />
        </mesh>

        {/* Structural timber pillars */}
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

        {/* Horizontal roof tie beam */}
        <mesh position={[0, 4.25, 3.25]} castShadow receiveShadow material={materials.darkTimber}>
          <boxGeometry args={[9.8, 0.34, 0.34]} />
        </mesh>

        {/* Pitched corrugated metal roof */}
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

        {/* Exhaust chimney */}
        <mesh position={[-3.2, 6.2, -1.8]} castShadow material={materials.steel}>
          <cylinderGeometry args={[0.32, 0.38, 3.2, 10]} />
        </mesh>

        {/* Sawmill Signboard on front fascia */}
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

        {/* Clean Open-Top Roller Conveyor & Circular Saw Intake Bench */}
        <group position={[5.6, 0.28, 1.35]}>
          {/* Steel side guide rails (open center so rollers & logs are crisp and visible) */}
          <mesh position={[0.25, 0.78, -0.72]} castShadow receiveShadow material={materials.steel}>
            <boxGeometry args={[5.5, 0.18, 0.12]} />
          </mesh>
          <mesh position={[0.25, 0.78, 0.72]} castShadow receiveShadow material={materials.steel}>
            <boxGeometry args={[5.5, 0.18, 0.12]} />
          </mesh>
          {/* Under-bed support frame */}
          <mesh position={[0.25, 0.62, 0]} receiveShadow material={materials.signDark}>
            <boxGeometry args={[5.3, 0.12, 1.28]} />
          </mesh>

          {/* Sturdy steel legs */}
          {[
            [-2.2, -0.66],
            [-2.2, 0.66],
            [0.25, -0.66],
            [0.25, 0.66],
            [2.7, -0.66],
            [2.7, 0.66],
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

          {/* Clean open circular saw blade rising smoothly through roller slot (no blocky orange box!) */}
          <mesh
            ref={sawBladeRef}
            position={[-1.55, 1.12, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow
            material={materials.sawSteel}
          >
            <cylinderGeometry args={[0.56, 0.56, 0.035, 24]} />
          </mesh>
          {/* Compact steel axle hub & under-guard */}
          <mesh
            position={[-1.55, 1.12, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            material={materials.steel}
          >
            <cylinderGeometry args={[0.12, 0.12, 0.1, 12]} />
          </mesh>
        </group>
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
          4. CHIOSCO UPGRADE (CURATO CON INSEGNA CENTRATA & SCAFFALE ATTREZZI)
         ================================================================ */}
      <group position={[8.4, 0, -5.2]} rotation={[0, -0.58, 0]}>
        {/* Wooden deck platform + front step */}
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[4.6, 0.28, 3.8]} />
        </mesh>
        <mesh position={[0, 0.07, 2.1]} receiveShadow material={materials.darkTimber}>
          <boxGeometry args={[3.6, 0.14, 0.45]} />
        </mesh>

        {/* Front counter with timber trim */}
        <mesh position={[0, 0.78, 1.35]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[4.0, 1.0, 0.65]} />
        </mesh>
        <mesh position={[0, 1.32, 1.38]} castShadow receiveShadow material={materials.lightWood}>
          <boxGeometry args={[4.28, 0.12, 0.88]} />
        </mesh>

        {/* Back wall + side half-walls */}
        <mesh position={[0, 1.78, -1.55]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[4.1, 3.05, 0.24]} />
        </mesh>
        <mesh position={[-1.98, 0.9, 0]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[0.18, 1.25, 2.9]} />
        </mesh>
        <mesh position={[1.98, 0.9, 0]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[0.18, 1.25, 2.9]} />
        </mesh>

        {/* Rear tool shelf with stacked mini planks & display log */}
        <mesh position={[0, 1.45, -1.2]} castShadow material={materials.darkTimber}>
          <boxGeometry args={[3.4, 0.1, 0.5]} />
        </mesh>
        <mesh position={[0, 2.15, -1.2]} castShadow material={materials.darkTimber}>
          <boxGeometry args={[3.4, 0.1, 0.5]} />
        </mesh>
        {/* Stacked planks on lower shelf */}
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

        {/* Corner timber posts + top fascia beams */}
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

        {/* Clean backward-sloped corrugated awning roof (high in front so signboard is 100% clear) */}
        <mesh
          position={[0, 3.48, 0.05]}
          rotation={[-0.16, 0, 0]}
          castShadow
          receiveShadow
          material={materials.kioskRoof}
        >
          <boxGeometry args={[5.0, 0.16, 4.5]} />
        </mesh>
        {/* Front roof trim fascia */}
        <mesh position={[0, 3.74, 2.24]} castShadow material={materials.darkTimber}>
          <boxGeometry args={[5.05, 0.22, 0.14]} />
        </mesh>

        {/* Warm hanging lantern under the front beam */}
        <mesh position={[-1.4, 3.12, 1.55]} material={materials.steel}>
          <cylinderGeometry args={[0.025, 0.025, 0.35, 6]} />
        </mesh>
        <mesh position={[-1.4, 2.9, 1.55]} material={materials.lanternGlow}>
          <boxGeometry args={[0.22, 0.26, 0.22]} />
        </mesh>

        {/* Fully visible, centered UPGRADE signboard mounted cleanly above the front fascia */}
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
    </group>
  );
}
