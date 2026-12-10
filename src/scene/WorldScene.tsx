import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { EffectComposer, N8AO } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useGameStore } from '../store/gameStore';
import { Terrain } from './Terrain';
import { ForestRenderer } from './ForestRenderer';
import { SawmillBase } from './SawmillBase';
import { SceneLighting } from './SceneLighting';

/**
 * Throttled FPS sampler — accumulates frames in refs and pushes to Zustand
 * only twice per second so React never re-renders inside useFrame.
 */
function FpsSampler() {
  const framesRef = useRef(0);
  const elapsedRef = useRef(0);

  useFrame((_, delta) => {
    framesRef.current += 1;
    elapsedRef.current += delta;
    if (elapsedRef.current >= 0.5) {
      const fps = Math.round(framesRef.current / elapsedRef.current);
      framesRef.current = 0;
      elapsedRef.current = 0;
      useGameStore.getState().setFps(fps);
    }
  });

  return null;
}

function SceneContent() {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const aoEnabled = useGameStore((s) => s.graphics.aoEnabled);

  return (
    <>
      <SceneLighting controlsRef={controlsRef} />
      <Terrain />
      <ForestRenderer />
      <SawmillBase />

      {/* Provisional orbital camera to explore the 10,000-tree forest (Sprint 1 adds 3rd/1st person) */}
      <OrbitControls
        ref={controlsRef}
        makeDefault
        target={[0, 2, 0]}
        enableDamping
        dampingFactor={0.06}
        minDistance={8}
        maxDistance={210}
        maxPolarAngle={Math.PI * 0.475}
      />

      {aoEnabled && (
        <EffectComposer multisampling={4}>
          <N8AO
            halfRes
            aoRadius={1.8}
            distanceFalloff={0.85}
            intensity={1.65}
            quality="medium"
          />
        </EffectComposer>
      )}

      <FpsSampler />
    </>
  );
}

export function WorldScene() {
  const renderScale = useGameStore((s) => s.graphics.renderScale);
  const shadowQuality = useGameStore((s) => s.graphics.shadowQuality);

  const dpr = Math.min(2, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) * renderScale);

  return (
    <Canvas
      shadows={shadowQuality !== 'off' ? 'percentage' : false}
      dpr={dpr}
      camera={{
        position: [26, 18, 30],
        fov: 50,
        near: 0.4,
        far: 900,
      }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 0.98,
      }}
      className="w-full h-full block"
    >
      <SceneContent />
    </Canvas>
  );
}
