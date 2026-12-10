import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { SHADOW_FRUSTUM_HALF, SHADOW_MAP_SIZES } from '../config/constants';
import { useGameStore } from '../store/gameStore';

interface SceneLightingProps {
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}

const SUN_DIRECTION = new THREE.Vector3(68, 86, 52).normalize();
const SUN_DISTANCE = 140;
const _lightOffset = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _snappedTarget = new THREE.Vector3();
const _lightRight = new THREE.Vector3();
const _lightUp = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);

export function SceneLighting({ controlsRef }: SceneLightingProps) {
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const fogRef = useRef<THREE.FogExp2>(null);
  const { scene } = useThree();

  const shadowQuality = useGameStore((s) => s.graphics.shadowQuality);
  const fogDistance = useGameStore((s) => s.graphics.fogDistance);

  const shadowMapSize = SHADOW_MAP_SIZES[shadowQuality];
  const castShadows = shadowQuality !== 'off';

  // Convert desired visibility distance (meters) into smooth exponential fog density
  const fogDensity = useMemo(() => {
    // At fogDistance meters, exp(-(d*density)^2) ≈ 0.14 -> soft atmospheric horizon
    return 1.38 / Math.max(120, fogDistance);
  }, [fogDistance]);

  // Precompute light-space orthonormal basis for texel snapping (prevents shadow shimmering)
  useMemo(() => {
    _lightRight.crossVectors(_worldUp, SUN_DIRECTION).normalize();
    _lightUp.crossVectors(SUN_DIRECTION, _lightRight).normalize();
  }, []);

  useFrame(() => {
    const light = dirLightRef.current;
    if (!light) return;

    const controls = controlsRef.current;
    if (controls) {
      _targetPos.copy(controls.target);
    } else {
      _targetPos.set(0, 0, 0);
    }

    // Snap target in light-space to shadow-map texel grid to eliminate shadow edge shimmering
    const mapSize = SHADOW_MAP_SIZES[useGameStore.getState().graphics.shadowQuality];
    if (mapSize > 0) {
      const texelSize = (SHADOW_FRUSTUM_HALF * 2) / mapSize;
      const projRight = Math.round(_targetPos.dot(_lightRight) / texelSize) * texelSize;
      const projUp = Math.round(_targetPos.dot(_lightUp) / texelSize) * texelSize;
      const projFwd = _targetPos.dot(SUN_DIRECTION);

      _snappedTarget
        .set(0, 0, 0)
        .addScaledVector(_lightRight, projRight)
        .addScaledVector(_lightUp, projUp)
        .addScaledVector(SUN_DIRECTION, projFwd);
    } else {
      _snappedTarget.copy(_targetPos);
    }

    _lightOffset.copy(SUN_DIRECTION).multiplyScalar(SUN_DISTANCE);
    light.position.copy(_snappedTarget).add(_lightOffset);
    light.target.position.copy(_snappedTarget);
    light.target.updateMatrixWorld();

    if (fogRef.current) {
      const targetDensity = 1.38 / Math.max(120, useGameStore.getState().graphics.fogDistance);
      fogRef.current.density = targetDensity;
    }

    // Ensure directional light target is attached to the scene graph
    if (!light.target.parent) {
      scene.add(light.target);
    }
  });

  return (
    <>
      {/* Calibrated natural blue sky (not overexposed) */}
      <Sky
        distance={4500}
        sunPosition={[SUN_DIRECTION.x * 100, SUN_DIRECTION.y * 100, SUN_DIRECTION.z * 100]}
        inclination={0.56}
        azimuth={0.22}
        turbidity={3.2}
        rayleigh={0.85}
        mieCoefficient={0.0035}
        mieDirectionalG={0.78}
      />

      {/* Soft distant atmospheric haze for endless forest depth */}
      <fogExp2 ref={fogRef} attach="fog" args={['#b8d2e6', fogDensity]} />
      <color attach="background" args={['#a9c9e2']} />

      {/* Natural outdoor sky/ground fill */}
      <hemisphereLight args={['#c8e2f8', '#4f5d3e', 0.72]} />

      {/* Main Sunlight with ±65m camera-following texel-snapped shadow frustum */}
      <directionalLight
        key={shadowQuality}
        ref={dirLightRef}
        position={[68, 86, 52]}
        intensity={2.15}
        color="#fff4df"
        castShadow={castShadows}
        shadow-mapSize-width={shadowMapSize || 1024}
        shadow-mapSize-height={shadowMapSize || 1024}
        shadow-camera-near={10}
        shadow-camera-far={340}
        shadow-camera-left={-SHADOW_FRUSTUM_HALF}
        shadow-camera-right={SHADOW_FRUSTUM_HALF}
        shadow-camera-top={SHADOW_FRUSTUM_HALF}
        shadow-camera-bottom={-SHADOW_FRUSTUM_HALF}
        shadow-bias={-0.00035}
        shadow-normalBias={0.04}
      />
    </>
  );
}
