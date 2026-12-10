import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export type ShowroomModelId =
  | 'tool-1'
  | 'tool-2'
  | 'tool-3'
  | 'tool-4'
  | 'tool-5'
  | 'machine-harvester';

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

  const mats = useMemo(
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
      handleWood: new THREE.MeshStandardMaterial({
        color: '#8f6239',
        roughness: 0.88,
        metalness: 0.0,
      }),
      handleDark: new THREE.MeshStandardMaterial({
        color: '#4e3522',
        roughness: 0.89,
        metalness: 0.0,
      }),
      grip: new THREE.MeshStandardMaterial({
        color: '#22262e',
        roughness: 0.94,
        metalness: 0.0,
      }),
      brass: new THREE.MeshStandardMaterial({
        color: '#d4a648',
        roughness: 0.42,
        metalness: 0.68,
      }),
      forgedIron: new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.52,
        metalness: 0.68,
      }),
      steel: new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.34,
        metalness: 0.8,
      }),
      brightEdge: new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        roughness: 0.18,
        metalness: 0.92,
      }),
      chainsawOrange: new THREE.MeshStandardMaterial({
        color: '#ea580c',
        roughness: 0.68,
        metalness: 0.1,
      }),
      chainsawCrimson: new THREE.MeshStandardMaterial({
        color: '#b91c1c',
        roughness: 0.64,
        metalness: 0.16,
      }),
      chainsawTurbo: new THREE.MeshStandardMaterial({
        color: '#059669',
        roughness: 0.54,
        metalness: 0.28,
      }),
      chainDark: new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.6,
        metalness: 0.55,
      }),
      harvesterYellow: new THREE.MeshStandardMaterial({
        color: '#eab308',
        roughness: 0.65,
        metalness: 0.18,
      }),
      cabGlass: new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        roughness: 0.25,
        metalness: 0.35,
      }),
    }),
    []
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (!isDraggingRef.current) {
      yawRef.current += dt * 0.55;
    }
    if (pivotRef.current) {
      pivotRef.current.rotation.y = yawRef.current;
      pivotRef.current.rotation.x = pitchRef.current;
    }
    if (pedestalRef.current) {
      pedestalRef.current.rotation.y = yawRef.current * 0.4;
    }
  });

  const isAxe = modelId === 'tool-1' || modelId === 'tool-2';
  const isReinforcedAxe = modelId === 'tool-2';
  const isChainsaw = modelId === 'tool-3' || modelId === 'tool-4' || modelId === 'tool-5';
  const chainsawMat =
    modelId === 'tool-3'
      ? mats.chainsawOrange
      : modelId === 'tool-4'
        ? mats.chainsawCrimson
        : mats.chainsawTurbo;
  const barLen = modelId === 'tool-3' ? 1.15 : modelId === 'tool-4' ? 1.45 : 1.72;

  return (
    <group>
      {/* Illuminated Workshop Pedestal */}
      <group position={[0, -1.08, 0]}>
        <mesh ref={pedestalRef} receiveShadow material={mats.pedestal}>
          <cylinderGeometry args={[1.45, 1.62, 0.22, 32]} />
        </mesh>
        <mesh position={[0, 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.pedestalRing}>
          <ringGeometry args={[1.32, 1.4, 48]} />
        </mesh>
      </group>

      {/* Rotatable 3D Showcase Model */}
      <group ref={pivotRef} position={[0, 0.05, 0]}>
        {isAxe && (
          <group rotation={[0, 0, -0.35]} position={[0, -0.1, 0]}>
            {/* Handle */}
            <mesh
              position={[0, 0, 0]}
              castShadow
              material={isReinforcedAxe ? mats.handleDark : mats.handleWood}
            >
              <cylinderGeometry args={[0.068, 0.088, 2.15, 12]} />
            </mesh>
            {/* Bottom leather grip wrap */}
            <mesh position={[0, -0.78, 0]} material={mats.grip}>
              <cylinderGeometry args={[0.094, 0.098, 0.52, 12]} />
            </mesh>
            {isReinforcedAxe && (
              <mesh position={[0, 0.56, 0]} material={mats.brass}>
                <cylinderGeometry args={[0.092, 0.092, 0.18, 12]} />
              </mesh>
            )}
            {/* Forged poll / eye */}
            <mesh position={[-0.04, 0.82, 0]} castShadow material={mats.forgedIron}>
              <boxGeometry args={[0.34, 0.34, 0.18]} />
            </mesh>
            {/* Metallic cheek */}
            <mesh
              position={[isReinforcedAxe ? 0.3 : 0.26, 0.82, 0]}
              castShadow
              material={mats.steel}
            >
              <boxGeometry
                args={[isReinforcedAxe ? 0.48 : 0.4, isReinforcedAxe ? 0.62 : 0.5, 0.085]}
              />
            </mesh>
            {/* Bright cutting edge */}
            <mesh position={[isReinforcedAxe ? 0.56 : 0.48, 0.82, 0]} material={mats.brightEdge}>
              <boxGeometry args={[0.08, isReinforcedAxe ? 0.66 : 0.54, 0.036]} />
            </mesh>
          </group>
        )}

        {isChainsaw && (
          <group position={[-0.35, -0.05, 0]}>
            {/* Engine Housing */}
            <mesh position={[-0.3, 0, 0]} castShadow material={chainsawMat}>
              <boxGeometry args={[0.88, 0.54, 0.52]} />
            </mesh>
            {/* Exhaust / side vent cover */}
            <mesh position={[-0.25, -0.02, 0.27]} material={mats.forgedIron}>
              <boxGeometry args={[0.42, 0.32, 0.05]} />
            </mesh>
            {/* Rear grip trigger handle */}
            <mesh position={[-0.92, -0.06, 0]} material={mats.grip}>
              <boxGeometry args={[0.4, 0.12, 0.16]} />
            </mesh>
            <mesh position={[-1.08, 0.08, 0]} material={mats.grip}>
              <boxGeometry args={[0.1, 0.34, 0.16]} />
            </mesh>
            {/* Top wrap handlebar */}
            <mesh position={[-0.18, 0.36, 0]} material={mats.grip}>
              <boxGeometry args={[0.54, 0.09, 0.58]} />
            </mesh>
            <mesh position={[-0.42, 0.26, -0.26]} material={mats.grip}>
              <boxGeometry args={[0.09, 0.22, 0.09]} />
            </mesh>
            <mesh position={[-0.42, 0.26, 0.26]} material={mats.grip}>
              <boxGeometry args={[0.09, 0.22, 0.09]} />
            </mesh>
            {/* Guide bar */}
            <mesh position={[0.12 + barLen * 0.5, -0.04, 0]} castShadow material={mats.steel}>
              <boxGeometry args={[barLen, 0.24, 0.06]} />
            </mesh>
            {/* Serrated chain rim */}
            <mesh position={[0.12 + barLen * 0.5, -0.04, 0]} material={mats.chainDark}>
              <boxGeometry args={[barLen + 0.08, 0.3, 0.04]} />
            </mesh>
            {/* Nose sprocket tip */}
            <mesh
              position={[0.12 + barLen, -0.04, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.brightEdge}
            >
              <cylinderGeometry args={[0.11, 0.11, 0.07, 16]} />
            </mesh>
            {modelId === 'tool-5' && (
              <mesh position={[-0.15, 0.3, 0]} material={mats.brass}>
                <boxGeometry args={[0.36, 0.1, 0.32]} />
              </mesh>
            )}
          </group>
        )}

        {modelId === 'machine-harvester' && (
          <group position={[0, -0.35, 0]} scale={0.78}>
            {/* Twin Heavy Caterpillar Tracks */}
            {[-0.68, 0.68].map((tz, i) => (
              <group key={i} position={[0, -0.35, tz]}>
                <mesh castShadow material={mats.chainDark}>
                  <boxGeometry args={[2.1, 0.42, 0.34]} />
                </mesh>
                {[-0.85, 0, 0.85].map((wx, wi) => (
                  <mesh
                    key={wi}
                    position={[wx, 0, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                    material={mats.steel}
                  >
                    <cylinderGeometry args={[0.21, 0.21, 0.36, 12]} />
                  </mesh>
                ))}
              </group>
            ))}

            {/* Armored Main Chassis */}
            <mesh position={[-0.08, 0.08, 0]} castShadow material={mats.harvesterYellow}>
              <boxGeometry args={[1.95, 0.48, 1.12]} />
            </mesh>
            <mesh position={[-0.78, 0.35, 0]} castShadow material={mats.forgedIron}>
              <boxGeometry args={[0.62, 0.45, 0.98]} />
            </mesh>

            {/* Operator Cabin */}
            <mesh position={[0.15, 0.68, 0]} castShadow material={mats.forgedIron}>
              <boxGeometry args={[0.92, 0.78, 0.92]} />
            </mesh>
            <mesh position={[0.25, 0.72, 0]} material={mats.cabGlass}>
              <boxGeometry args={[0.78, 0.54, 0.95]} />
            </mesh>
            <mesh position={[0.15, 1.12, 0]} material={mats.harvesterYellow}>
              <boxGeometry args={[0.98, 0.1, 0.98]} />
            </mesh>

            {/* Articulated Hydraulic Boom Arm + Felling Saw Head */}
            <group position={[0.65, 0.42, 0]} rotation={[0, 0, 0.42]}>
              <mesh position={[0.45, 0, 0]} castShadow material={mats.harvesterYellow}>
                <boxGeometry args={[1.05, 0.2, 0.22]} />
              </mesh>
              <group position={[0.95, 0, 0]} rotation={[0, 0, -0.95]}>
                <mesh position={[0.42, 0, 0]} castShadow material={mats.forgedIron}>
                  <boxGeometry args={[0.9, 0.16, 0.18]} />
                </mesh>
                {/* Rotating Felling Grapple & Saw Head */}
                <group position={[0.9, -0.1, 0]} rotation={[0, 0, 0.53]}>
                  <mesh castShadow material={mats.chainsawOrange}>
                    <boxGeometry args={[0.38, 0.52, 0.42]} />
                  </mesh>
                  <mesh position={[0.22, -0.18, 0]} material={mats.brightEdge}>
                    <cylinderGeometry args={[0.28, 0.28, 0.05, 16]} />
                  </mesh>
                </group>
              </group>
            </group>
          </group>
        )}
      </group>
    </group>
  );
}

export function ShowroomPreview3D({ modelId }: ShowroomPreview3DProps) {
  const yawRef = useRef(0.6);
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
        camera={{ position: [0, 0.7, 4.1], fov: 38, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}
      >
        <ambientLight intensity={0.65} />
        <directionalLight position={[4, 6, 5]} intensity={2.1} color="#fff7e6" />
        <directionalLight position={[-4, 3, -4]} intensity={0.9} color="#7dd3fc" />
        <pointLight position={[0, -0.7, 1.8]} intensity={1.1} color="#34d399" distance={6} />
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
