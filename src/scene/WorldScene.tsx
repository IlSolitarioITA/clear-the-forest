import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { EffectComposer, N8AO } from '@react-three/postprocessing';
import * as THREE from 'three';
import { useGameStore } from '../store/gameStore';
import { Terrain } from './Terrain';
import { ForestRenderer } from './ForestRenderer';
import { SawmillBase } from './SawmillBase';
import { SceneLighting } from './SceneLighting';
import { PlayerCharacter } from './PlayerCharacter';
import { FallingAndLogs } from './FallingAndLogs';
import { ForestHarvester } from './ForestHarvester';
import { ForestTruck } from './ForestTruck';
import { AutoLoggers } from './AutoLoggers';
import { HomeCamera } from './HomeCamera';
import { MountainRing } from './MountainRing';
import { MountainCabin } from './MountainCabin';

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
  const aoEnabled = useGameStore((s) => s.graphics.aoEnabled);
  const renderScale = useGameStore((s) => s.graphics.renderScale);
  const appScreen = useGameStore((s) => s.appScreen);

  return (
    <>
      <SceneLighting />
      <Terrain />
      <MountainRing />
      <MountainCabin />
      <ForestRenderer />
      <SawmillBase />
      {appScreen === 'home' ? (
        <HomeCamera />
      ) : (
        <>
          <FallingAndLogs />
          <PlayerCharacter />
          <ForestHarvester />
          <ForestTruck />
          <AutoLoggers />
        </>
      )}

      {aoEnabled && (
        <EffectComposer multisampling={4}>
          <N8AO
            halfRes={renderScale < 1.0}
            aoRadius={1.65}
            distanceFalloff={0.85}
            intensity={1.45}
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

  const nativeDpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const dpr = Math.max(0.75, Math.min(2, nativeDpr * renderScale));

  return (
    <Canvas
      shadows={shadowQuality !== 'off' ? 'percentage' : false}
      dpr={dpr}
      camera={{
        position: [0, 8, 22],
        fov: 54,
        near: 0.25,
        far: 1650,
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
