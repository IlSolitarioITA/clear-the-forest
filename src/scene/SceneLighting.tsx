import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import { SHADOW_FRUSTUM_HALF, SHADOW_MAP_SIZES } from '../config/constants';
import { audioEngine } from '../engine/audioEngine';
import { worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

const SUN_DIRECTION = new THREE.Vector3(68, 92, 54).normalize();
const SUN_DISTANCE = 135;
const _lightOffset = new THREE.Vector3();
const _snappedTarget = new THREE.Vector3();
const _lightRight = new THREE.Vector3();
const _lightUp = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);

export function SceneLighting() {
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const fogRef = useRef<THREE.FogExp2>(null);
  const { scene } = useThree();

  const shadowQuality = useGameStore((s) => s.graphics.shadowQuality);
  const fogDistance = useGameStore((s) => s.graphics.fogDistance);

  const shadowMapSize = SHADOW_MAP_SIZES[shadowQuality];
  const castShadows = shadowQuality !== 'off';

  // Lighter, crisper exponential haze so distant forest & sky stay sharp, not milky
  const fogDensity = useMemo(() => {
    return 0.78 / Math.max(150, fogDistance);
  }, [fogDistance]);

  useMemo(() => {
    _lightRight.crossVectors(_worldUp, SUN_DIRECTION).normalize();
    _lightUp.crossVectors(SUN_DIRECTION, _lightRight).normalize();
  }, []);

  useFrame((state) => {
    audioEngine.updateWind(state.clock.elapsedTime);
    const light = dirLightRef.current;
    if (!light) return;

    const targetPos = worldSim.playerPos;

    // Snap shadow target in light-space to texel grid to prevent shadow edge shimmering
    const mapSize = SHADOW_MAP_SIZES[useGameStore.getState().graphics.shadowQuality];
    if (mapSize > 0) {
      const texelSize = (SHADOW_FRUSTUM_HALF * 2) / mapSize;
      const projRight = Math.round(targetPos.dot(_lightRight) / texelSize) * texelSize;
      const projUp = Math.round(targetPos.dot(_lightUp) / texelSize) * texelSize;
      const projFwd = targetPos.dot(SUN_DIRECTION);

      _snappedTarget
        .set(0, 0, 0)
        .addScaledVector(_lightRight, projRight)
        .addScaledVector(_lightUp, projUp)
        .addScaledVector(SUN_DIRECTION, projFwd);
    } else {
      _snappedTarget.copy(targetPos);
    }

    _lightOffset.copy(SUN_DIRECTION).multiplyScalar(SUN_DISTANCE);
    light.position.copy(_snappedTarget).add(_lightOffset);
    light.target.position.copy(_snappedTarget);
    light.target.updateMatrixWorld();

    if (fogRef.current) {
      const st = useGameStore.getState();
      // Lighter crystal-clear haze when overlooking the entire valley from the summit cabin
      fogRef.current.density =
        st.playerLocation === 'cabin'
          ? 0.22 / Math.max(460, st.graphics.fogDistance)
          : 0.78 / Math.max(150, st.graphics.fogDistance);
    }

    if (!light.target.parent) {
      scene.add(light.target);
    }
  });

  return (
    <>
      {/* Calibrated natural blue sky with warm horizon scattering */}
      <Sky
        distance={4500}
        sunPosition={[SUN_DIRECTION.x * 100, SUN_DIRECTION.y * 100, SUN_DIRECTION.z * 100]}
        inclination={0.56}
        azimuth={0.22}
        turbidity={2.6}
        rayleigh={0.72}
        mieCoefficient={0.0025}
        mieDirectionalG={0.84}
      />

      {/* Realistic atmospheric horizon depth haze */}
      <fogExp2 ref={fogRef} attach="fog" args={['#a8cbe6', fogDensity]} />
      <color attach="background" args={['#94c0e4']} />

      {/* Natural outdoor sky-to-forest-floor bounce fill */}
      <hemisphereLight args={['#c4e0ff', '#3e4f30', 0.78]} />

      {/* Tight ±48m player-following texel-snapped warm afternoon sunlight */}
      <directionalLight
        key={shadowQuality}
        ref={dirLightRef}
        position={[68, 92, 54]}
        intensity={2.45}
        color="#fff2d6"
        castShadow={castShadows}
        shadow-mapSize-width={shadowMapSize || 1024}
        shadow-mapSize-height={shadowMapSize || 1024}
        shadow-camera-near={15}
        shadow-camera-far={290}
        shadow-camera-left={-SHADOW_FRUSTUM_HALF}
        shadow-camera-right={SHADOW_FRUSTUM_HALF}
        shadow-camera-top={SHADOW_FRUSTUM_HALF}
        shadow-camera-bottom={-SHADOW_FRUSTUM_HALF}
        shadow-bias={-0.00018}
        shadow-normalBias={0.024}
      />
    </>
  );
}
