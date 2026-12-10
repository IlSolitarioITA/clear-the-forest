import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getTerrainHeight } from '../engine/terrainMath';
import { worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

const _lookTarget = new THREE.Vector3(0, 4, 0);

/**
 * Smooth panoramic camera sweeping over the 10,000-tree valley and central sawmill
 * while the Home Page is active (zero React state mutations in useFrame).
 */
export function HomeCamera() {
  const { camera } = useThree();

  useFrame((state) => {
    if (useGameStore.getState().appScreen !== 'home') return;

    const t = state.clock.elapsedTime * 0.085;
    const radius = 58 + Math.sin(t * 0.7) * 14;
    const camX = Math.cos(t) * radius;
    const camZ = Math.sin(t) * radius;
    const groundY = getTerrainHeight(camX, camZ);
    const camY = Math.max(groundY + 14, 24 + Math.sin(t * 1.1) * 5);

    camera.position.set(camX, camY, camZ);
    _lookTarget.set(Math.sin(t * 0.5) * 10, 4.5, Math.cos(t * 0.5) * 10);
    camera.lookAt(_lookTarget);

    // Keep shadow frustum centered near the sawmill clearing during the panoramic shot
    worldSim.playerPos.set(0, 0, 0);
  });

  return null;
}
