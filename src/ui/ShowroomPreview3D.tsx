import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AutoDroneModel,
  AxeModel,
  ChainsawModel,
  CollectorDroneModel,
  FuelStationStylePreviewModel,
  HarvesterModel,
  SawmillStylePreviewModel,
  TruckModel,
} from '../assets/toolAndMachineMeshes';

export type ShowroomModelId =
  | 'tool-1'
  | 'tool-2'
  | 'tool-3'
  | 'tool-4'
  | 'tool-5'
  | 'machine-harvester'
  | 'machine-truck-1'
  | 'machine-truck-2'
  | 'machine-truck-3'
  | 'machine-drone'
  | 'machine-collector-drone'
  | 'style-sawmill-1'
  | 'style-sawmill-2'
  | 'style-sawmill-3'
  | 'style-fuel-1'
  | 'style-fuel-2'
  | 'style-fuel-3';

interface ShowroomPreview3DProps {
  modelId: ShowroomModelId;
}

interface TurntableProps {
  modelId: ShowroomModelId;
  yawRef: React.MutableRefObject<number>;
  pitchRef: React.MutableRefObject<number>;
  isDraggingRef: React.MutableRefObject<boolean>;
}

function ShowroomModel({ modelId, yawRef, pitchRef, isDraggingRef }: TurntableProps) {
  const pivotRef = useRef<THREE.Group>(null);
  const pedestalRef = useRef<THREE.Mesh>(null);
  const harvesterSawRef = useRef<THREE.Mesh>(null);

  const pedestalMats = useMemo(
    () => ({
      pedestal: new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.72,
        metalness: 0.25,
      }),
      pedestalRing: new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#059669',
        emissiveIntensity: 0.65,
        roughness: 0.4,
        metalness: 0.2,
      }),
    }),
    []
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (!isDraggingRef.current) {
      yawRef.current += dt * 0.52;
    }
    if (pivotRef.current) {
      pivotRef.current.rotation.y = yawRef.current;
      pivotRef.current.rotation.x = pitchRef.current;
    }
    if (pedestalRef.current) {
      pedestalRef.current.rotation.y = yawRef.current * 0.4;
    }
    if (harvesterSawRef.current) {
      harvesterSawRef.current.rotation.y += dt * 8.0;
    }
  });

  return (
    <group>
      {/* Illuminated Workshop Pedestal */}
      <group position={[0, -1.12, 0]}>
        <mesh ref={pedestalRef} receiveShadow material={pedestalMats.pedestal}>
          <cylinderGeometry args={[1.5, 1.68, 0.22, 32]} />
        </mesh>
        <mesh
          position={[0, 0.115, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={pedestalMats.pedestalRing}
        >
          <ringGeometry args={[1.36, 1.44, 48]} />
        </mesh>
      </group>

      {/* Rotatable 3D Showcase Model */}
      <group ref={pivotRef} position={[0, 0.02, 0]}>
        {modelId === 'tool-1' && (
          <group rotation={[0, 0, -0.35]} position={[0, -0.05, 0]} scale={1.12}>
            <AxeModel tier={1} />
          </group>
        )}
        {modelId === 'tool-2' && (
          <group rotation={[0, 0, -0.35]} position={[0, -0.05, 0]} scale={1.12}>
            <AxeModel tier={2} />
          </group>
        )}
        {modelId === 'tool-3' && (
          <group position={[-0.1, 0, 0]} scale={1.25}>
            <ChainsawModel tier={3} />
          </group>
        )}
        {modelId === 'tool-4' && (
          <group position={[-0.15, 0, 0]} scale={1.08}>
            <ChainsawModel tier={4} />
          </group>
        )}
        {modelId === 'tool-5' && (
          <group position={[-0.2, 0, 0]} scale={0.96}>
            <ChainsawModel tier={5} />
          </group>
        )}
        {modelId === 'machine-harvester' && (
          <group position={[0, -0.82, -0.2]} rotation={[0, Math.PI * 0.25, 0]} scale={0.44}>
            <HarvesterModel sawDiscRef={harvesterSawRef} />
          </group>
        )}
        {modelId === 'machine-truck-1' && (
          <group position={[0, -0.82, 0]} rotation={[0, Math.PI * 0.25, 0]} scale={0.46}>
            <TruckModel tier={1} />
          </group>
        )}
        {modelId === 'machine-truck-2' && (
          <group position={[0, -0.82, 0]} rotation={[0, Math.PI * 0.25, 0]} scale={0.4}>
            <TruckModel tier={2} />
          </group>
        )}
        {modelId === 'machine-truck-3' && (
          <group position={[0, -0.82, 0]} rotation={[0, Math.PI * 0.25, 0]} scale={0.34}>
            <TruckModel tier={3} />
          </group>
        )}
        {modelId === 'machine-drone' && (
          <group position={[0, 0.05, 0]} scale={1.35}>
            <AutoDroneModel />
          </group>
        )}
        {modelId === 'machine-collector-drone' && (
          <group position={[0, 0.05, 0]} scale={1.25}>
            <CollectorDroneModel />
          </group>
        )}
        {modelId === 'style-sawmill-1' && <SawmillStylePreviewModel level={1} />}
        {modelId === 'style-sawmill-2' && <SawmillStylePreviewModel level={2} />}
        {modelId === 'style-sawmill-3' && <SawmillStylePreviewModel level={3} />}
        {modelId === 'style-fuel-1' && <FuelStationStylePreviewModel level={1} />}
        {modelId === 'style-fuel-2' && <FuelStationStylePreviewModel level={2} />}
        {modelId === 'style-fuel-3' && <FuelStationStylePreviewModel level={3} />}
      </group>
    </group>
  );
}

export function ShowroomPreview3D({ modelId }: ShowroomPreview3DProps) {
  const yawRef = useRef(0.55);
  const pitchRef = useRef(0.18);
  const isDraggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = true;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };

    yawRef.current += dx * 0.012;
    pitchRef.current = Math.max(-0.65, Math.min(0.75, pitchRef.current + dy * 0.009));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative h-64 w-full cursor-grab overflow-hidden rounded-xl border border-white/10 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 active:cursor-grabbing sm:h-72"
    >
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.75, 4.2], fov: 38, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}
      >
        <ambientLight intensity={0.68} />
        <directionalLight position={[4, 6, 5]} intensity={2.15} color="#fff7e6" />
        <directionalLight position={[-4, 3, -4]} intensity={0.95} color="#7dd3fc" />
        <pointLight position={[0, -0.7, 1.8]} intensity={1.15} color="#34d399" distance={6} />
        <ShowroomModel
          modelId={modelId}
          yawRef={yawRef}
          pitchRef={pitchRef}
          isDraggingRef={isDraggingRef}
        />
      </Canvas>

      <div className="pointer-events-none absolute right-3 bottom-2.5 rounded-lg border border-white/10 bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-slate-300 backdrop-blur-sm">
        Trascina per ruotare 360°
      </div>
    </div>
  );
}
