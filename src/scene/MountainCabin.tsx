import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AxeModel, ChainsawModel } from '../assets/toolAndMachineMeshes';
import { CABIN_X, CABIN_Y, CABIN_Z } from '../config/constants';
import { TOOL_TIERS } from '../config/upgrades';
import { useGameStore } from '../store/gameStore';

const SMOKE_COUNT = 14;
const STEAM_COUNT = 12;
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Giant Ultra-Detailed Alpine Log Cabin perched on the North Summit Plateau (0, 96, -305),
 * facing +Z straight over the 500x500m valley, Sawmill, and Fuel Station.
 * Includes Living Room with animated fireplace, Trophy Room ("Sala degli Attrezzi") displaying
 * every unlocked 3D Axe/Chainsaw + Commemorative Plaque, and Panoramic Viewing Terrace.
 */
export function MountainCabin() {
  const unlockedToolTier = useGameStore((s) => s.unlockedToolTier);
  const playerName = useGameStore((s) => s.playerName);
  const gameMode = useGameStore((s) => s.gameMode);
  const felledCount = useGameStore((s) => s.felledCount);
  const totalWoodGenerated = useGameStore((s) => s.totalWoodGenerated);
  const totalWoodSold = useGameStore((s) => s.totalWoodSold);
  const teaDrinkActive = useGameStore((s) => s.teaDrinkActive);
  const cabinSeatId = useGameStore((s) => s.cabinSeatId);

  const fireLightRef = useRef<THREE.PointLight>(null);
  const flameMainRef = useRef<THREE.Mesh>(null);
  const flameSubRef = useRef<THREE.Mesh>(null);
  const smokeMeshRef = useRef<THREE.InstancedMesh>(null);
  const steamMeshRef = useRef<THREE.InstancedMesh>(null);

  const smokeGeo = useMemo(() => new THREE.DodecahedronGeometry(0.45, 1), []);
  const steamGeo = useMemo(() => new THREE.SphereGeometry(0.032, 6, 6), []);
  const mats = useMemo(
    () => ({
      stone: new THREE.MeshStandardMaterial({
        color: '#63686e',
        roughness: 0.95,
        metalness: 0.02,
        envMapIntensity: 0.2,
        flatShading: true,
      }),
      stoneDark: new THREE.MeshStandardMaterial({
        color: '#464b52',
        roughness: 0.96,
        metalness: 0.02,
        envMapIntensity: 0.18,
      }),
      logCedar: new THREE.MeshStandardMaterial({
        color: '#7c5334',
        roughness: 0.9,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      logDark: new THREE.MeshStandardMaterial({
        color: '#523622',
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      floorWood: new THREE.MeshStandardMaterial({
        color: '#8e6540',
        roughness: 0.86,
        metalness: 0.0,
        envMapIntensity: 0.22,
      }),
      deckWood: new THREE.MeshStandardMaterial({
        color: '#755336',
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.2,
      }),
      roofSlate: new THREE.MeshStandardMaterial({
        color: '#343c44',
        roughness: 0.88,
        metalness: 0.12,
        envMapIntensity: 0.22,
      }),
      glass: new THREE.MeshStandardMaterial({
        color: '#8ecae6',
        roughness: 0.14,
        metalness: 0.15,
        transparent: true,
        opacity: 0.24,
        envMapIntensity: 0.65,
      }),
      rug: new THREE.MeshStandardMaterial({
        color: '#8c3b2b',
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0.15,
      }),
      rugTrim: new THREE.MeshStandardMaterial({
        color: '#d4a359',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.16,
      }),
      leather: new THREE.MeshStandardMaterial({
        color: '#593320',
        roughness: 0.78,
        metalness: 0.04,
        envMapIntensity: 0.22,
      }),
      fabric: new THREE.MeshStandardMaterial({
        color: '#3d5a45',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.16,
      }),
      brass: new THREE.MeshStandardMaterial({
        color: '#d4a648',
        roughness: 0.36,
        metalness: 0.78,
        envMapIntensity: 0.42,
      }),
      darkIron: new THREE.MeshStandardMaterial({
        color: '#252b33',
        roughness: 0.56,
        metalness: 0.62,
        envMapIntensity: 0.28,
      }),
      plaqueBg: new THREE.MeshStandardMaterial({
        color: '#1b232e',
        roughness: 0.75,
        metalness: 0.15,
        envMapIntensity: 0.22,
      }),
      flameOrange: new THREE.MeshStandardMaterial({
        color: '#fb923c',
        emissive: '#f97316',
        emissiveIntensity: 2.2,
        roughness: 0.4,
      }),
      flameYellow: new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#facc15',
        emissiveIntensity: 2.5,
        roughness: 0.3,
      }),
      warmGlow: new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fbbf24',
        emissiveIntensity: 1.4,
        roughness: 0.3,
      }),
      smokeMat: new THREE.MeshStandardMaterial({
        color: '#d8e0e8',
        roughness: 0.98,
        metalness: 0.0,
        transparent: true,
        opacity: 0.32,
      }),
      ceramic: new THREE.MeshStandardMaterial({
        color: '#f5f2eb',
        roughness: 0.45,
        metalness: 0.04,
      }),
      teaLiquid: new THREE.MeshStandardMaterial({
        color: '#92400e',
        roughness: 0.25,
        metalness: 0.05,
      }),
      cushionWarm: new THREE.MeshStandardMaterial({
        color: '#b45309',
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.16,
      }),
      steamMat: new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        roughness: 0.95,
        transparent: true,
        opacity: 0.28,
      }),
      paintGreen: new THREE.MeshStandardMaterial({ color: '#3a5f3b', roughness: 0.9 }),
      paintSky: new THREE.MeshStandardMaterial({ color: '#6ba3c8', roughness: 0.9 }),
      bookRed: new THREE.MeshStandardMaterial({ color: '#9b2c2c', roughness: 0.92 }),
      bookBlue: new THREE.MeshStandardMaterial({ color: '#2b4c7e', roughness: 0.92 }),
      bookGold: new THREE.MeshStandardMaterial({ color: '#b7791f', roughness: 0.92 }),
    }),
    []
  );

  useEffect(() => {
    return () => {
      smokeGeo.dispose();
      steamGeo.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [smokeGeo, steamGeo, mats]);

  useLayoutEffect(() => {
    const mesh = smokeMeshRef.current;
    if (mesh) mesh.frustumCulled = false;
    const steam = steamMeshRef.current;
    if (steam) steam.frustumCulled = false;
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;

    // Flickering warm fireplace light & animated 3D flames (zero useState!)
    if (fireLightRef.current) {
      fireLightRef.current.intensity = 4.5 + Math.sin(t * 11) * 0.65 + Math.cos(t * 17) * 0.45;
    }
    if (flameMainRef.current) {
      flameMainRef.current.scale.set(
        1 + Math.sin(t * 14) * 0.14,
        1 + Math.cos(t * 19) * 0.22,
        1 + Math.sin(t * 12) * 0.14
      );
      flameMainRef.current.rotation.y = t * 1.4;
    }
    if (flameSubRef.current) {
      flameSubRef.current.scale.set(
        1 + Math.cos(t * 16) * 0.18,
        1 + Math.sin(t * 21) * 0.25,
        1 + Math.cos(t * 13) * 0.16
      );
    }

    // Rising gentle chimney smoke puffs (InstancedMesh)
    const smoke = smokeMeshRef.current;
    if (smoke) {
      for (let i = 0; i < SMOKE_COUNT; i++) {
        const phase = (t * 0.18 + i / SMOKE_COUNT) % 1;
        const driftX = Math.sin(phase * 4.2 + i) * (0.35 + phase * 1.8);
        const driftZ = phase * 2.4 + Math.cos(phase * 3.1 + i) * 0.4;
        _pos.set(-7.2 + driftX, 8.2 + phase * 9.5, -0.8 + driftZ);
        _quat.identity();
        const s = (0.45 + phase * 1.65) * (1 - Math.pow(phase, 3));
        _scale.setScalar(Math.max(0.01, s));
        _mat.compose(_pos, _quat, _scale);
        smoke.setMatrixAt(i, _mat);
      }
      smoke.instanceMatrix.needsUpdate = true;
    }

    // Gentle rising tea steam wisps above indoor mug & terrace mug (InstancedMesh)
    const steam = steamMeshRef.current;
    if (steam) {
      const st = useGameStore.getState();
      const hideIndoor = st.teaDrinkActive && st.cabinSeatId !== 'terrace_bench';
      const hideTerrace = st.teaDrinkActive && st.cabinSeatId === 'terrace_bench';
      for (let i = 0; i < STEAM_COUNT; i++) {
        const isTerrace = i >= STEAM_COUNT / 2;
        if ((isTerrace && hideTerrace) || (!isTerrace && hideIndoor)) {
          steam.setMatrixAt(i, _zeroMatrix);
          continue;
        }
        const phase = (t * 0.55 + (i % 6) / 6) % 1;
        const baseX = isTerrace ? -3.15 : -2.65;
        const baseY = isTerrace ? 1.06 : 1.08;
        const baseZ = isTerrace ? 7.2 : -0.45;
        _pos.set(
          baseX + Math.sin(phase * 6 + i) * 0.035,
          baseY + phase * 0.34,
          baseZ + Math.cos(phase * 5 + i) * 0.035
        );
        _quat.identity();
        const s = (0.5 + phase * 1.1) * (1 - phase);
        _scale.setScalar(Math.max(0.01, s));
        _mat.compose(_pos, _quat, _scale);
        steam.setMatrixAt(i, _mat);
      }
      steam.instanceMatrix.needsUpdate = true;
    }
  });

  const woodSoldPct =
    totalWoodGenerated > 0 ? Math.min(100, (totalWoodSold / totalWoodGenerated) * 100) : 0;
  const modeLabel =
    gameMode === 'total'
      ? 'Disboscamento Totale'
      : gameMode === 'creative'
        ? 'Creativa (Test)'
        : 'Classica';

  // Horizontal log wall courses (Y = 0.65 .. 4.15)
  const logCourseYs = [0.65, 1.15, 1.65, 2.15, 2.65, 3.15, 3.65, 4.15];

  return (
    <group name="mountain-summit-cabin" position={[CABIN_X, CABIN_Y, CABIN_Z]}>
      {/* =====================================================================
          1. NATURAL STONE FOUNDATION & FLOOR DECK
         ===================================================================== */}
      {/* Main Cabin Stone Plinth (x: -7.8..10.8, z: -5.8..4.2) */}
      <mesh position={[1.5, -0.45, -0.8]} castShadow receiveShadow material={mats.stone}>
        <boxGeometry args={[18.8, 1.7, 10.4]} />
      </mesh>
      {/* Interior Hardwood Floor (top at y = 0.42) */}
      <mesh position={[1.5, 0.36, -0.8]} receiveShadow material={mats.floorWood}>
        <boxGeometry args={[18.2, 0.12, 9.8]} />
      </mesh>

      {/* Panoramic South Viewing Terrace Deck (x: -8.2..10.8, z: 4.0..9.2) */}
      <mesh position={[1.3, 0.35, 6.6]} castShadow receiveShadow material={mats.deckWood}>
        <boxGeometry args={[19.0, 0.14, 5.2]} />
      </mesh>
      {/* Heavy Stone & Timber Terrace Support Piers */}
      {[-7.4, -2.6, 2.2, 7.0, 10.2].map((px, i) => (
        <mesh key={i} position={[px, -1.2, 8.8]} castShadow material={mats.stoneDark}>
          <boxGeometry args={[0.72, 3.2, 0.72]} />
        </mesh>
      ))}

      {/* =====================================================================
          2. INTERLOCKING LOG WALLS & CORNER NOTCHES
         ===================================================================== */}
      {/* North Back Wall (z = -5.5, full length x = -7.5..10.5) */}
      {logCourseYs.map((ly, i) => (
        <mesh
          key={`n-${i}`}
          position={[1.5, ly, -5.5]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
          receiveShadow
          material={i % 2 === 0 ? mats.logCedar : mats.logDark}
        >
          <cylinderGeometry args={[0.25, 0.25, 18.8, 10]} />
        </mesh>
      ))}

      {/* West Wall (x = -7.5, z = -5.5..4.0) */}
      {logCourseYs.map((ly, i) => (
        <mesh
          key={`w-${i}`}
          position={[-7.5, ly, -0.75]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
          receiveShadow
          material={i % 2 === 0 ? mats.logDark : mats.logCedar}
        >
          <cylinderGeometry args={[0.25, 0.25, 10.2, 10]} />
        </mesh>
      ))}

      {/* East Wall (x = 10.5, z = -5.5..4.0) */}
      {logCourseYs.map((ly, i) => (
        <mesh
          key={`e-${i}`}
          position={[10.5, ly, -0.75]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
          receiveShadow
          material={i % 2 === 0 ? mats.logDark : mats.logCedar}
        >
          <cylinderGeometry args={[0.25, 0.25, 10.2, 10]} />
        </mesh>
      ))}

      {/* Dividing Interior Wall between Living Room & Trophy Room (x = 4.5, open archway z = -1.6..1.4) */}
      <mesh position={[4.5, 2.35, -3.55]} castShadow receiveShadow material={mats.logCedar}>
        <boxGeometry args={[0.36, 3.9, 3.9]} />
      </mesh>
      <mesh position={[4.5, 2.35, 2.7]} castShadow receiveShadow material={mats.logCedar}>
        <boxGeometry args={[0.36, 3.9, 2.6]} />
      </mesh>
      <mesh position={[4.5, 3.82, -0.1]} castShadow material={mats.logDark}>
        <boxGeometry args={[0.42, 0.96, 3.2]} />
      </mesh>

      {/* Panoramic South Wall (z = 4.0) with Wide Open Terrace Doorway (x = -1.6..1.6) & Floor-to-Ceiling Glass */}
      {/* Low timber knee-wall under panoramic windows */}
      <mesh position={[-4.55, 0.85, 4.0]} castShadow material={mats.logCedar}>
        <boxGeometry args={[5.9, 0.85, 0.36]} />
      </mesh>
      <mesh position={[6.05, 0.85, 4.0]} castShadow material={mats.logCedar}>
        <boxGeometry args={[8.9, 0.85, 0.36]} />
      </mesh>
      {/* Top header beam above windows & doorway */}
      <mesh position={[1.5, 4.08, 4.0]} castShadow material={mats.logDark}>
        <boxGeometry args={[18.8, 0.65, 0.42]} />
      </mesh>
      {/* Timber window mullions & doorway jambs */}
      {[-7.5, -4.5, -1.65, 1.65, 4.5, 7.5, 10.5].map((mx, i) => (
        <mesh key={`mull-${i}`} position={[mx, 2.4, 4.0]} castShadow material={mats.logDark}>
          <boxGeometry args={[0.28, 3.95, 0.36]} />
        </mesh>
      ))}
      {/* Panoramic Glass Panes (left & right of open terrace doorway) */}
      <mesh position={[-4.58, 2.52, 4.0]} material={mats.glass}>
        <boxGeometry args={[5.7, 2.55, 0.06]} />
      </mesh>
      <mesh position={[6.08, 2.52, 4.0]} material={mats.glass}>
        <boxGeometry args={[8.6, 2.55, 0.06]} />
      </mesh>

      {/* =====================================================================
          3. OVERHANGING GABLE ROOF, EXPOSED BEAMS & STONE CHIMNEY
         ===================================================================== */}
      <mesh
        position={[1.5, 5.55, -3.4]}
        rotation={[-0.36, 0, 0]}
        castShadow
        receiveShadow
        material={mats.roofSlate}
      >
        <boxGeometry args={[20.6, 0.24, 6.8]} />
      </mesh>
      <mesh
        position={[1.5, 5.55, 1.9]}
        rotation={[0.36, 0, 0]}
        castShadow
        receiveShadow
        material={mats.roofSlate}
      >
        <boxGeometry args={[20.6, 0.24, 6.8]} />
      </mesh>
      {/* Exposed Central Timber Ridge Beam & Cross Rafters */}
      <mesh position={[1.5, 6.62, -0.75]} castShadow material={mats.logDark}>
        <boxGeometry args={[20.8, 0.38, 0.38]} />
      </mesh>
      {[-6.0, -2.0, 2.0, 6.0, 9.5].map((rx, i) => (
        <mesh key={`raf-${i}`} position={[rx, 4.32, -0.75]} material={mats.logDark}>
          <boxGeometry args={[0.26, 0.26, 9.8]} />
        </mesh>
      ))}

      {/* Tall Stone Chimney Stack + Animated Smoke Puffs */}
      <mesh position={[-7.2, 4.2, -0.8]} castShadow receiveShadow material={mats.stone}>
        <boxGeometry args={[1.65, 8.2, 2.2]} />
      </mesh>
      <mesh position={[-7.2, 8.4, -0.8]} castShadow material={mats.stoneDark}>
        <boxGeometry args={[1.85, 0.28, 2.4]} />
      </mesh>
      <instancedMesh ref={smokeMeshRef} args={[smokeGeo, mats.smokeMat, SMOKE_COUNT]} />
      <instancedMesh ref={steamMeshRef} args={[steamGeo, mats.steamMat, STEAM_COUNT]} />

      {/* Warm Overhead Interior Ceiling Lanterns */}
      {[-2.2, 1.8].map((lx, i) => (
        <group key={`ceil-lan-${i}`} position={[lx, 4.15, -0.75]}>
          <mesh position={[0, 0.25, 0]} material={mats.darkIron}>
            <cylinderGeometry args={[0.025, 0.025, 0.5, 6]} />
          </mesh>
          <mesh material={mats.warmGlow}>
            <cylinderGeometry args={[0.16, 0.14, 0.24, 10]} />
          </mesh>
          <mesh position={[0, 0.14, 0]} material={mats.brass}>
            <coneGeometry args={[0.24, 0.1, 10]} />
          </mesh>
        </group>
      ))}

      {/* Stacked Firewood Basket beside the Stone Fireplace */}
      <group position={[-6.45, 0.42, 1.35]}>
        <mesh position={[0, 0.16, 0]} castShadow material={mats.darkIron}>
          <boxGeometry args={[0.72, 0.32, 0.85]} />
        </mesh>
        {[
          [-0.14, 0.34, 0],
          [0.14, 0.34, 0],
          [0, 0.48, 0],
        ].map(([wx, wy, wz], wi) => (
          <mesh key={wi} position={[wx, wy, wz]} rotation={[Math.PI / 2, 0, 0]} material={mats.logCedar}>
            <cylinderGeometry args={[0.11, 0.11, 0.72, 8]} />
          </mesh>
        ))}
      </group>

      {/* =====================================================================
          4. LIVING ROOM INTERIORS (Fireplace, Rug, Sofa, Table, Bookshelf, Art)
         ===================================================================== */}
      {/* Stone Fireplace Hearth, Mantel & Animated Fire */}
      <group position={[-6.45, 0.42, -0.8]}>
        <mesh position={[0, 0.16, 0]} receiveShadow material={mats.stoneDark}>
          <boxGeometry args={[1.55, 0.32, 2.55]} />
        </mesh>
        <mesh position={[-0.2, 1.35, -0.95]} castShadow material={mats.stone}>
          <boxGeometry args={[1.15, 2.1, 0.55]} />
        </mesh>
        <mesh position={[-0.2, 1.35, 0.95]} castShadow material={mats.stone}>
          <boxGeometry args={[1.15, 2.1, 0.55]} />
        </mesh>
        <mesh position={[-0.1, 2.45, 0]} castShadow material={mats.logDark}>
          <boxGeometry args={[1.45, 0.24, 2.65]} />
        </mesh>
        {/* Glowing Firewood & Flickering 3D Flames */}
        <mesh position={[0.1, 0.42, -0.18]} rotation={[0, 0.3, Math.PI / 2]} material={mats.logDark}>
          <cylinderGeometry args={[0.11, 0.11, 0.9, 8]} />
        </mesh>
        <mesh position={[0.1, 0.42, 0.18]} rotation={[0, -0.35, Math.PI / 2]} material={mats.logDark}>
          <cylinderGeometry args={[0.11, 0.11, 0.9, 8]} />
        </mesh>
        <mesh ref={flameMainRef} position={[0.12, 0.78, 0]} material={mats.flameOrange}>
          <coneGeometry args={[0.28, 0.72, 7]} />
        </mesh>
        <mesh ref={flameSubRef} position={[0.18, 0.68, 0.12]} material={mats.flameYellow}>
          <coneGeometry args={[0.16, 0.46, 6]} />
        </mesh>
        <pointLight
          ref={fireLightRef}
          position={[0.9, 1.2, 0]}
          color="#ff9933"
          intensity={4.5}
          distance={16}
          decay={1.8}
        />
      </group>

      {/* Cozy Woven Carpet */}
      <mesh position={[-2.2, 0.44, -0.6]} receiveShadow material={mats.rug}>
        <boxGeometry args={[5.4, 0.03, 4.0]} />
      </mesh>
      <mesh position={[-2.2, 0.445, -0.6]} receiveShadow material={mats.rugTrim}>
        <boxGeometry args={[4.8, 0.028, 3.4]} />
      </mesh>
      <mesh position={[-2.2, 0.45, -0.6]} receiveShadow material={mats.rug}>
        <boxGeometry args={[4.4, 0.028, 3.0]} />
      </mesh>

      {/* Leather Sofa facing Fireplace & View */}
      <group position={[-0.6, 0.42, -2.2]} rotation={[0, -0.35, 0]}>
        <mesh position={[0, 0.32, 0]} castShadow receiveShadow material={mats.leather}>
          <boxGeometry args={[2.6, 0.48, 0.95]} />
        </mesh>
        <mesh position={[0, 0.78, -0.36]} castShadow material={mats.leather}>
          <boxGeometry args={[2.6, 0.65, 0.24]} />
        </mesh>
        <mesh position={[-1.22, 0.54, 0]} castShadow material={mats.leather}>
          <boxGeometry args={[0.24, 0.42, 0.96]} />
        </mesh>
        <mesh position={[1.22, 0.54, 0]} castShadow material={mats.leather}>
          <boxGeometry args={[0.24, 0.42, 0.96]} />
        </mesh>
        {/* Cozy Throw Cushions */}
        <mesh position={[-0.78, 0.68, -0.14]} rotation={[0.25, 0.18, 0.12]} material={mats.cushionWarm}>
          <boxGeometry args={[0.42, 0.36, 0.16]} />
        </mesh>
        <mesh position={[0.78, 0.68, -0.14]} rotation={[0.25, -0.18, -0.12]} material={mats.fabric}>
          <boxGeometry args={[0.42, 0.36, 0.16]} />
        </mesh>
      </group>

      {/* Forest-Green Armchair */}
      <group position={[-3.4, 0.42, 1.3]} rotation={[0, 2.55, 0]}>
        <mesh position={[0, 0.3, 0]} castShadow material={mats.fabric}>
          <boxGeometry args={[1.05, 0.44, 0.95]} />
        </mesh>
        <mesh position={[0, 0.74, -0.36]} castShadow material={mats.fabric}>
          <boxGeometry args={[1.05, 0.6, 0.22]} />
        </mesh>
      </group>

      {/* Solid Timber Coffee Table + Ceramic Mug + Glowing Brass Lantern */}
      <group position={[-2.3, 0.42, -0.6]}>
        <mesh position={[0, 0.46, 0]} castShadow receiveShadow material={mats.logCedar}>
          <boxGeometry args={[1.75, 0.1, 1.0]} />
        </mesh>
        {[
          [-0.75, -0.38],
          [0.75, -0.38],
          [-0.75, 0.38],
          [0.75, 0.38],
        ].map(([lx, lz], i) => (
          <mesh key={i} position={[lx, 0.22, lz]} material={mats.logDark}>
            <boxGeometry args={[0.1, 0.44, 0.1]} />
          </mesh>
        ))}
        {/* Steaming Ceramic Teacup & Saucer (hides while player is holding it to drink!) */}
        <mesh position={[-0.35, 0.52, 0.15]} material={mats.ceramic}>
          <cylinderGeometry args={[0.1, 0.08, 0.02, 12]} />
        </mesh>
        {!(teaDrinkActive && cabinSeatId !== 'terrace_bench') && (
          <group position={[-0.35, 0.59, 0.15]}>
            <mesh castShadow material={mats.ceramic}>
              <cylinderGeometry args={[0.062, 0.052, 0.13, 12]} />
            </mesh>
            <mesh position={[0, 0.055, 0]} material={mats.teaLiquid}>
              <cylinderGeometry args={[0.052, 0.052, 0.02, 10]} />
            </mesh>
            <mesh position={[0.068, 0, 0]} material={mats.ceramic}>
              <torusGeometry args={[0.032, 0.01, 6, 10]} />
            </mesh>
          </group>
        )}
        {/* Warm Brass Lantern */}
        <mesh position={[0.42, 0.62, -0.1]} material={mats.warmGlow}>
          <cylinderGeometry args={[0.08, 0.08, 0.22, 8]} />
        </mesh>
        <mesh position={[0.42, 0.76, -0.1]} material={mats.brass}>
          <coneGeometry args={[0.12, 0.09, 8]} />
        </mesh>
      </group>

      {/* Wooden Bookshelf & Framed Forest Paintings on North Wall */}
      <group position={[-4.6, 0.42, -4.95]}>
        <mesh position={[0, 1.25, 0]} castShadow material={mats.logDark}>
          <boxGeometry args={[1.9, 2.5, 0.46]} />
        </mesh>
        {[0.55, 1.15, 1.75].map((sy, si) => (
          <group key={si} position={[0, sy, 0.06]}>
            <mesh position={[-0.55, 0.16, 0]} material={mats.bookRed}>
              <boxGeometry args={[0.22, 0.32, 0.28]} />
            </mesh>
            <mesh position={[-0.22, 0.14, 0]} material={mats.bookBlue}>
              <boxGeometry args={[0.28, 0.28, 0.28]} />
            </mesh>
            <mesh position={[0.25, 0.17, 0]} material={mats.bookGold}>
              <boxGeometry args={[0.35, 0.34, 0.28]} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Framed Forest Painting */}
      <group position={[-1.0, 2.55, -5.18]}>
        <mesh castShadow material={mats.logDark}>
          <boxGeometry args={[2.3, 1.45, 0.1]} />
        </mesh>
        <mesh position={[0, 0.22, 0.06]} material={mats.paintSky}>
          <boxGeometry args={[2.02, 0.72, 0.02]} />
        </mesh>
        <mesh position={[0, -0.28, 0.06]} material={mats.paintGreen}>
          <boxGeometry args={[2.02, 0.48, 0.02]} />
        </mesh>
      </group>

      {/* =====================================================================
          5. TROPHY ROOM ("SALA DEGLI ATTREZZI" — East Wing x = 4.5..10.5)
         ===================================================================== */}
      <pointLight position={[7.5, 3.6, -1.0]} color="#fde68a" intensity={3.2} distance={13} decay={1.8} />

      {/* Room Title Header above Archway */}
      <Text
        position={[7.5, 3.65, -5.16]}
        fontSize={0.34}
        color="#fbbf24"
        anchorX="center"
        anchorY="middle"
        fontWeight={800}
      >
        SALA DEI TROFEI
      </Text>

      {/* Commemorative Victory Plaque on North Trophy Wall */}
      <group position={[7.5, 2.25, -5.15]}>
        <mesh castShadow material={mats.brass}>
          <boxGeometry args={[3.8, 2.05, 0.1]} />
        </mesh>
        <mesh position={[0, 0, 0.06]} material={mats.plaqueBg}>
          <boxGeometry args={[3.56, 1.82, 0.04]} />
        </mesh>
        <Text
          position={[0, 0.62, 0.1]}
          fontSize={0.21}
          color="#fbbf24"
          anchorX="center"
          anchorY="middle"
          fontWeight={800}
        >
          MAESTRO DELLA FORESTA
        </Text>
        <Text
          position={[0, 0.22, 0.1]}
          fontSize={0.28}
          color="#f8fafc"
          anchorX="center"
          anchorY="middle"
          fontWeight={800}
        >
          {playerName.toUpperCase()}
        </Text>
        <Text
          position={[0, -0.18, 0.1]}
          fontSize={0.16}
          color="#34d399"
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          {`Modalita: ${modeLabel}`}
        </Text>
        <Text
          position={[0, -0.52, 0.1]}
          fontSize={0.155}
          color="#cbd5e1"
          anchorX="center"
          anchorY="middle"
          fontWeight={700}
        >
          {`Alberi: ${felledCount.toLocaleString('it-IT')}  •  Legna Venduta: ${woodSoldPct.toFixed(1)}%`}
        </Text>
      </group>

      {/* Wall-Mounted Illuminated Tool Display Rack on East Wall (displays all unlocked Axes & Chainsaws in 3D!) */}
      {TOOL_TIERS.map((spec, idx) => {
        const unlocked = spec.tier <= unlockedToolTier;
        const tz = -3.8 + idx * 1.72;
        return (
          <group key={spec.tier} position={[10.12, 2.15, tz]} rotation={[0, -Math.PI / 2, 0]}>
            {/* Display Mounting Panel */}
            <mesh castShadow material={mats.plaqueBg}>
              <boxGeometry args={[1.45, 2.1, 0.08]} />
            </mesh>
            {/* Top warm LED accent strip */}
            <mesh position={[0, 0.96, 0.06]} material={unlocked ? mats.warmGlow : mats.darkIron}>
              <boxGeometry args={[1.2, 0.06, 0.06]} />
            </mesh>
            {/* Physical 3D Tool Model if unlocked by the player */}
            {unlocked && (
              <group position={[0, 0.08, 0.24]}>
                {!spec.isChainsaw ? (
                  <group rotation={[0, 0, -0.25]} scale={0.72}>
                    <AxeModel tier={spec.tier === 2 ? 2 : 1} />
                  </group>
                ) : (
                  <group position={[-0.08, 0, 0]} scale={0.58}>
                    <ChainsawModel tier={(spec.tier === 3 ? 3 : spec.tier === 4 ? 4 : 5) as 3 | 4 | 5} />
                  </group>
                )}
              </group>
            )}
            {/* Brass Nameplate underneath */}
            <mesh position={[0, -0.82, 0.06]} material={mats.brass}>
              <boxGeometry args={[1.28, 0.26, 0.03]} />
            </mesh>
            <Text
              position={[0, -0.82, 0.09]}
              fontSize={0.095}
              color="#0f172a"
              anchorX="center"
              anchorY="middle"
              fontWeight={800}
            >
              {unlocked ? `T${spec.tier} · ${spec.name}` : `Tier ${spec.tier} (Non sbloccato)`}
            </Text>
          </group>
        );
      })}

      {/* =====================================================================
          6. PANORAMIC VIEWING TERRACE (Railings, Chairs, Bench & Brass Telescope)
         ===================================================================== */}
      {/* South Front Railing (z = 9.05) */}
      <mesh position={[1.3, 1.38, 9.05]} castShadow material={mats.logDark}>
        <boxGeometry args={[18.8, 0.12, 0.14]} />
      </mesh>
      <mesh position={[1.3, 0.92, 9.05]} castShadow material={mats.logCedar}>
        <boxGeometry args={[18.8, 0.08, 0.1]} />
      </mesh>
      {/* West & East Side Railings */}
      <mesh position={[-8.05, 1.38, 6.55]} castShadow material={mats.logDark}>
        <boxGeometry args={[0.14, 0.12, 5.1]} />
      </mesh>
      <mesh position={[10.65, 1.38, 6.55]} castShadow material={mats.logDark}>
        <boxGeometry args={[0.14, 0.12, 5.1]} />
      </mesh>
      {/* Railing Vertical Posts */}
      {[-8.05, -5.0, -2.0, 1.0, 4.0, 7.0, 10.65].map((px, i) => (
        <mesh key={`post-${i}`} position={[px, 0.92, 9.05]} castShadow material={mats.logDark}>
          <boxGeometry args={[0.16, 1.06, 0.16]} />
        </mesh>
      ))}
      {/* Warm Terrace Corner Lanterns */}
      {[-8.05, 10.65].map((lx, i) => (
        <mesh key={`tlan-${i}`} position={[lx, 1.62, 9.05]} material={mats.warmGlow}>
          <boxGeometry args={[0.24, 0.3, 0.24]} />
        </mesh>
      ))}

      {/* Wooden Lounge Bench + Side Tea Table overlooking the Valley */}
      <group position={[-4.8, 0.42, 7.2]}>
        <mesh position={[0, 0.46, 0]} castShadow material={mats.logCedar}>
          <boxGeometry args={[2.2, 0.1, 0.62]} />
        </mesh>
        <mesh position={[0, 0.85, -0.26]} rotation={[-0.18, 0, 0]} castShadow material={mats.logCedar}>
          <boxGeometry args={[2.2, 0.52, 0.08]} />
        </mesh>
        <mesh position={[-0.95, 0.22, 0]} material={mats.logDark}>
          <boxGeometry args={[0.12, 0.44, 0.52]} />
        </mesh>
        <mesh position={[0.95, 0.22, 0]} material={mats.logDark}>
          <boxGeometry args={[0.12, 0.44, 0.52]} />
        </mesh>
      </group>

      {/* Terrace Side Table with Second Steaming Teacup */}
      <group position={[-3.15, 0.42, 7.2]}>
        <mesh position={[0, 0.5, 0]} castShadow material={mats.logCedar}>
          <cylinderGeometry args={[0.38, 0.36, 0.08, 14]} />
        </mesh>
        <mesh position={[0, 0.25, 0]} material={mats.logDark}>
          <cylinderGeometry args={[0.08, 0.14, 0.5, 10]} />
        </mesh>
        <mesh position={[0, 0.55, 0]} material={mats.ceramic}>
          <cylinderGeometry args={[0.1, 0.08, 0.02, 12]} />
        </mesh>
        {!(teaDrinkActive && cabinSeatId === 'terrace_bench') && (
          <group position={[0, 0.62, 0]}>
            <mesh castShadow material={mats.ceramic}>
              <cylinderGeometry args={[0.062, 0.052, 0.13, 12]} />
            </mesh>
            <mesh position={[0, 0.055, 0]} material={mats.teaLiquid}>
              <cylinderGeometry args={[0.052, 0.052, 0.02, 10]} />
            </mesh>
            <mesh position={[0.068, 0, 0]} material={mats.ceramic}>
              <torusGeometry args={[0.032, 0.01, 6, 10]} />
            </mesh>
          </group>
        )}
      </group>

      {/* Panoramic Brass & Iron Viewing Telescope aimed directly at the 500x500m Valley & Sawmill */}
      <group position={[0.0, 0.42, 8.35]}>
        <mesh position={[0, 0.62, 0]} castShadow material={mats.darkIron}>
          <cylinderGeometry args={[0.07, 0.11, 1.24, 12]} />
        </mesh>
        <mesh position={[0, 0.05, 0]} material={mats.darkIron}>
          <cylinderGeometry args={[0.28, 0.32, 0.1, 14]} />
        </mesh>
        <group position={[0, 1.28, 0]} rotation={[0.3, 0, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow material={mats.brass}>
            <cylinderGeometry args={[0.095, 0.065, 0.82, 16]} />
          </mesh>
          <mesh position={[0, 0, 0.42]} rotation={[Math.PI / 2, 0, 0]} material={mats.darkIron}>
            <cylinderGeometry args={[0.105, 0.105, 0.08, 16]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
