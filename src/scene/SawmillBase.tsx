import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

const LOG_STACK_OFFSETS: ReadonlyArray<[number, number, number]> = [
  // Bottom row (4 logs)
  [-1.05, 0.34, 0],
  [-0.35, 0.34, 0],
  [0.35, 0.34, 0],
  [1.05, 0.34, 0],
  // Second row (3 logs)
  [-0.7, 0.94, 0],
  [0, 0.94, 0],
  [0.7, 0.94, 0],
  // Top row (2 logs)
  [-0.35, 1.54, 0],
  [0.35, 1.54, 0],
];

export function SawmillBase() {
  const sawBladeRef = useRef<THREE.Mesh>(null);

  const materials = useMemo(() => {
    return {
      darkTimber: new THREE.MeshStandardMaterial({
        color: '#4e3726',
        roughness: 0.9,
        metalness: 0.0,
        envMapIntensity: 0.25,
      }),
      plankWood: new THREE.MeshStandardMaterial({
        color: '#825c3c',
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.25,
      }),
      lightWood: new THREE.MeshStandardMaterial({
        color: '#c9a374',
        roughness: 0.86,
        metalness: 0.0,
        envMapIntensity: 0.25,
      }),
      corrugatedRoof: new THREE.MeshStandardMaterial({
        color: '#5a6670',
        roughness: 0.62,
        metalness: 0.42,
        envMapIntensity: 0.35,
      }),
      kioskRoof: new THREE.MeshStandardMaterial({
        color: '#9e3e2a',
        roughness: 0.68,
        metalness: 0.22,
        envMapIntensity: 0.3,
      }),
      concrete: new THREE.MeshStandardMaterial({
        color: '#7f7d77',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      hazardOrange: new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        roughness: 0.72,
        metalness: 0.05,
        envMapIntensity: 0.25,
      }),
      hazardStripe: new THREE.MeshStandardMaterial({
        color: '#ea580c',
        roughness: 0.75,
        metalness: 0.05,
        envMapIntensity: 0.25,
      }),
      steel: new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.48,
        metalness: 0.65,
        envMapIntensity: 0.4,
      }),
      sawSteel: new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.32,
        metalness: 0.85,
        envMapIntensity: 0.5,
      }),
      signDark: new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.8,
        metalness: 0.1,
        envMapIntensity: 0.25,
      }),
    };
  }, []);

  // Rotate circular saw blade smoothly & highlight drop-off border when unloading
  useFrame((state, delta) => {
    if (sawBladeRef.current) {
      const unloading = worldSim.inDropoffZone && useGameStore.getState().carriedLogs.length > 0;
      sawBladeRef.current.rotation.z -= delta * (unloading ? 18.0 : 9.5);
    }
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
        {/* Partial right wall leaving wide intake opening */}
        <mesh position={[4.65, 2.25, -1.65]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[0.3, 4.0, 3.1]} />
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

        {/* Pitched corrugated metal roof (two slopes + ridge cap) */}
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

        {/* Intake Bench / Conveyor leading into the circular saw */}
        <group position={[5.6, 0.28, 1.35]}>
          {/* Steel table frame */}
          <mesh position={[0, 0.72, 0]} castShadow receiveShadow material={materials.steel}>
            <boxGeometry args={[4.4, 0.22, 1.5]} />
          </mesh>
          {/* Legs */}
          {[
            [-1.9, -0.58],
            [-1.9, 0.58],
            [1.9, -0.58],
            [1.9, 0.58],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, 0.36, lz]} castShadow material={materials.steel}>
              <boxGeometry args={[0.14, 0.72, 0.14]} />
            </mesh>
          ))}
          {/* Conveyor rollers */}
          {[-1.6, -0.8, 0, 0.8, 1.6].map((rx, i) => (
            <mesh
              key={i}
              position={[rx, 0.88, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              castShadow
              material={materials.corrugatedRoof}
            >
              <cylinderGeometry args={[0.09, 0.09, 1.32, 10]} />
            </mesh>
          ))}
          {/* Spinning circular saw blade + safety guard */}
          <mesh
            ref={sawBladeRef}
            position={[-1.45, 1.28, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow
            material={materials.sawSteel}
          >
            <cylinderGeometry args={[0.62, 0.62, 0.04, 24]} />
          </mesh>
          <mesh position={[-1.45, 1.68, 0]} castShadow material={materials.hazardStripe}>
            <boxGeometry args={[1.38, 0.42, 0.24]} />
          </mesh>
        </group>
      </group>

      {/* ================================================================
          2. PIAZZOLA DI SCARICO LEGNA (LOG DROP-OFF ZONE)
         ================================================================ */}
      <group position={[5.2, 0, 4.8]}>
        {/* Concrete drop pad */}
        <mesh position={[0, 0.06, 0]} receiveShadow material={materials.concrete}>
          <boxGeometry args={[7.2, 0.12, 5.4]} />
        </mesh>

        {/* High-visibility yellow/orange perimeter frame */}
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

        {/* Inner orange diagonal accent stripes */}
        {[-2.0, 0, 2.0].map((sx, idx) => (
          <mesh key={idx} position={[sx, 0.125, 0]} receiveShadow material={materials.hazardStripe}>
            <boxGeometry args={[0.22, 0.02, 3.8]} />
          </mesh>
        ))}

        {/* Corner safety bollards */}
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

        {/* Drop-off zone signage post */}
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
        {/* Timber cradle rails */}
        <mesh position={[0, 0.12, -1.6]} castShadow receiveShadow material={materials.darkTimber}>
          <boxGeometry args={[3.6, 0.24, 0.26]} />
        </mesh>
        <mesh position={[0, 0.12, 1.6]} castShadow receiveShadow material={materials.darkTimber}>
          <boxGeometry args={[3.6, 0.24, 0.26]} />
        </mesh>
        {/* Side retaining stakes */}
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

        {/* Stacked logs */}
        {LOG_STACK_OFFSETS.map(([lx, ly, lz], i) => (
          <group key={i} position={[lx, ly, lz]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh castShadow receiveShadow material={materials.darkTimber}>
              <cylinderGeometry args={[0.31, 0.33, 4.4, 9]} />
            </mesh>
            {/* Cut wood end caps */}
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
          4. CHIOSCO UPGRADE
         ================================================================ */}
      <group position={[8.4, 0, -5.2]} rotation={[0, -0.58, 0]}>
        {/* Wooden deck */}
        <mesh position={[0, 0.14, 0]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[4.4, 0.28, 3.6]} />
        </mesh>
        {/* Front counter */}
        <mesh position={[0, 0.78, 1.35]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[3.9, 1.0, 0.65]} />
        </mesh>
        <mesh position={[0, 1.32, 1.38]} castShadow receiveShadow material={materials.lightWood}>
          <boxGeometry args={[4.15, 0.12, 0.85]} />
        </mesh>
        {/* Back wall */}
        <mesh position={[0, 1.75, -1.45]} castShadow receiveShadow material={materials.plankWood}>
          <boxGeometry args={[3.9, 2.95, 0.24]} />
        </mesh>
        {/* Corner posts */}
        {[
          [-1.92, -1.45],
          [1.92, -1.45],
          [-1.92, 1.45],
          [1.92, 1.45],
        ].map(([px, pz], i) => (
          <mesh key={i} position={[px, 1.75, pz]} castShadow material={materials.darkTimber}>
            <boxGeometry args={[0.22, 3.1, 0.22]} />
          </mesh>
        ))}
        {/* Sloped metal awning roof */}
        <mesh
          position={[0, 3.45, 0.1]}
          rotation={[0.2, 0, 0]}
          castShadow
          receiveShadow
          material={materials.kioskRoof}
        >
          <boxGeometry args={[4.8, 0.16, 4.4]} />
        </mesh>
        {/* Upgrade sign */}
        <mesh position={[0, 3.05, 1.68]} castShadow material={materials.signDark}>
          <boxGeometry args={[3.1, 0.68, 0.12]} />
        </mesh>
        <Text
          position={[0, 3.06, 1.76]}
          fontSize={0.34}
          color="#34d399"
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          UPGRADE
        </Text>
      </group>
    </group>
  );
}
