import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AutoDroneModel } from '../assets/toolAndMachineMeshes';
import { getTreeAssets, LOG_TINTS } from '../assets/treeGeometries';
import {
  DROPOFF_CENTER_X,
  DROPOFF_CENTER_Z,
  SAWMILL_INTAKE_POS,
  TreeSpecies,
  TreeState,
} from '../config/constants';
import { MAX_DRONES } from '../config/upgrades';
import { audioEngine } from '../engine/audioEngine';
import { damageTree, getForestData, type ForestData } from '../engine/forestData';
import { getTerrainHeight } from '../engine/terrainMath';
import { spawnFlyingLog, worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

type DronePhase = 'seeking' | 'chopping' | 'returning';

interface DroneAgent {
  phase: DronePhase;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetTreeIdx: number;
  chopTimer: number;
  carriedSpecies: TreeSpecies | null;
}

const DRONE_SPEED = 14.5;
const DRONE_DAMAGE = 26;
const DRONE_CHOP_INTERVAL = 0.32;

const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

function isTargetValid(forest: ForestData, idx: number, includeStumps: boolean): boolean {
  if (idx < 0 || idx >= forest.count) return false;
  if (forest.hp[idx] <= 0) return false;
  const st = forest.state[idx];
  return st === TreeState.Alive || (includeStumps && st === TreeState.Stump);
}

function pickNearestAvailableTarget(
  forest: ForestData,
  fromX: number,
  fromZ: number,
  includeStumps: boolean,
  claimed: Set<number>
): number {
  let bestIdx = -1;
  let bestDistSq = Infinity;

  for (let i = 0; i < forest.count; i++) {
    if (!isTargetValid(forest, i, includeStumps)) continue;
    if (claimed.has(i)) continue;
    const dx = forest.posX[i] - fromX;
    const dz = forest.posZ[i] - fromZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function AutoLoggers() {
  const forest = useMemo(() => getForestData(), []);
  const assets = useMemo(() => getTreeAssets(), []);
  const droneCount = useGameStore((s) => s.droneCount);

  const droneRefs = useRef<Array<THREE.Group | null>>(new Array(MAX_DRONES).fill(null));
  const beamRefs = useRef<Array<THREE.Mesh | null>>(new Array(MAX_DRONES).fill(null));
  const carriedLogsMeshRef = useRef<THREE.InstancedMesh>(null);

  const agentsRef = useRef<DroneAgent[]>(
    Array.from({ length: MAX_DRONES }, (_, i) => {
      const angle = (i / MAX_DRONES) * Math.PI * 2;
      const sx = DROPOFF_CENTER_X + Math.cos(angle) * 3.5;
      const sz = DROPOFF_CENTER_Z + Math.sin(angle) * 3.5;
      return {
        phase: 'seeking',
        x: sx,
        y: 3.5,
        z: sz,
        yaw: angle,
        targetTreeIdx: -1,
        chopTimer: 0,
        carriedSpecies: null,
      };
    })
  );

  const beamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.78,
      }),
    []
  );

  useLayoutEffect(() => {
    const mesh = carriedLogsMeshRef.current;
    if (!mesh) return;
    const c = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_DRONES; i++) {
      mesh.setMatrixAt(i, _zeroMatrix);
      mesh.setColorAt(i, c);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
  }, [droneCount]);

  useFrame((state, rawDelta) => {
    const storeState = useGameStore.getState();
    const count = storeState.droneCount;
    if (count <= 0) return;
    const includeStumps = storeState.gameMode === 'total';

    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const agents = agentsRef.current;
    const carriedMesh = carriedLogsMeshRef.current;

    const claimed = new Set<number>();
    for (let i = 0; i < count; i++) {
      if (agents[i].targetTreeIdx >= 0) claimed.add(agents[i].targetTreeIdx);
    }

    for (let i = 0; i < count; i++) {
      const a = agents[i];
      const group = droneRefs.current[i];
      const beam = beamRefs.current[i];
      let showBeam = false;

      if (a.phase === 'seeking') {
        // Strict anti-bug validation: detach immediately if another entity already felled the tree
        if (!isTargetValid(forest, a.targetTreeIdx, includeStumps)) {
          a.targetTreeIdx = pickNearestAvailableTarget(forest, a.x, a.z, includeStumps, claimed);
          if (a.targetTreeIdx >= 0) claimed.add(a.targetTreeIdx);
        }

        if (a.targetTreeIdx >= 0) {
          const tx = forest.posX[a.targetTreeIdx];
          const tz = forest.posZ[a.targetTreeIdx];
          const dx = tx - a.x;
          const dz = tz - a.z;
          const dist = Math.hypot(dx, dz);

          if (dist <= 2.3) {
            a.phase = 'chopping';
            a.chopTimer = 0.1;
          } else {
            const step = Math.min(dist, DRONE_SPEED * dt);
            a.x += (dx / dist) * step;
            a.z += (dz / dist) * step;
            a.yaw = Math.atan2(dx, dz);
          }
        }
      } else if (a.phase === 'chopping') {
        if (!isTargetValid(forest, a.targetTreeIdx, includeStumps)) {
          a.targetTreeIdx = -1;
          a.phase = 'seeking';
        } else {
          showBeam = true;
          const tx = forest.posX[a.targetTreeIdx];
          const tz = forest.posZ[a.targetTreeIdx];
          a.yaw = Math.atan2(tx - a.x, tz - a.z);

          a.chopTimer -= dt;
          if (a.chopTimer <= 0) {
            a.chopTimer = DRONE_CHOP_INTERVAL;
            // Re-verify alive & hp > 0 right before applying damage
            if (!isTargetValid(forest, a.targetTreeIdx, includeStumps)) {
              a.targetTreeIdx = -1;
              a.phase = 'seeking';
            } else {
              const res = damageTree(forest, a.targetTreeIdx, DRONE_DAMAGE, tx - a.x, tz - a.z);
              if (!res) {
                a.targetTreeIdx = -1;
                a.phase = 'seeking';
              } else if (res.felled || res.stumpCleared) {
                audioEngine.playDroneCutPulse();
                a.carriedSpecies = res.species;
                a.targetTreeIdx = -1;
                a.phase = 'returning';
              }
            }
          }
        }
      } else if (a.phase === 'returning') {
        const dx = DROPOFF_CENTER_X - a.x;
        const dz = DROPOFF_CENTER_Z - a.z;
        const dist = Math.hypot(dx, dz);

        if (dist <= 1.8) {
          if (a.carriedSpecies !== null) {
            spawnFlyingLog(
              a.carriedSpecies,
              a.x,
              a.y - 0.65,
              a.z,
              SAWMILL_INTAKE_POS[0],
              SAWMILL_INTAKE_POS[1],
              SAWMILL_INTAKE_POS[2],
              a.yaw
            );
            a.carriedSpecies = null;
          }
          a.phase = 'seeking';
        } else {
          const step = Math.min(dist, DRONE_SPEED * 1.1 * dt);
          a.x += (dx / dist) * step;
          a.z += (dz / dist) * step;
          a.yaw = Math.atan2(dx, dz);
        }
      }

      // Smooth hover altitude over local terrain + sync live coords for Minimap
      const desiredY = getTerrainHeight(a.x, a.z) + 3.1 + Math.sin(t * 3.4 + i * 1.7) * 0.28;
      a.y += (desiredY - a.y) * Math.min(1, dt * 6);
      worldSim.dronePositions[i].active = true;
      worldSim.dronePositions[i].x = a.x;
      worldSim.dronePositions[i].z = a.z;

      if (group) {
        group.position.set(a.x, a.y, a.z);
        group.rotation.set(a.phase !== 'chopping' ? 0.14 : 0, a.yaw, 0);
      }

      if (beam) {
        beam.visible = showBeam;
        if (showBeam) {
          beam.scale.set(1 + Math.sin(t * 40) * 0.25, 1, 1);
        }
      }

      // Render carried log hanging underneath returning drones via InstancedMesh
      if (carriedMesh) {
        if (a.carriedSpecies !== null) {
          _pos.set(a.x, a.y - 0.62, a.z);
          _euler.set(0, a.yaw, 0);
          _quat.setFromEuler(_euler);
          _scale.set(0.68, 0.68, 0.68);
          _mat.compose(_pos, _quat, _scale);
          carriedMesh.setMatrixAt(i, _mat);
          carriedMesh.setColorAt(i, LOG_TINTS[a.carriedSpecies]);
        } else {
          carriedMesh.setMatrixAt(i, _zeroMatrix);
        }
      }
    }

    if (carriedMesh) {
      for (let j = count; j < MAX_DRONES; j++) {
        carriedMesh.setMatrixAt(j, _zeroMatrix);
        worldSim.dronePositions[j].active = false;
      }
      carriedMesh.instanceMatrix.needsUpdate = true;
      if (carriedMesh.instanceColor) carriedMesh.instanceColor.needsUpdate = true;
    }
  });

  if (droneCount <= 0) return null;

  return (
    <group name="auto-loggers-root">
      {Array.from({ length: droneCount }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            droneRefs.current[i] = el;
          }}
        >
          <AutoDroneModel scale={0.92} />
          {/* Animated amber cutting beam when chopping */}
          <mesh
            ref={(el) => {
              beamRefs.current[i] = el;
            }}
            position={[0, -0.5, 1.15]}
            rotation={[Math.PI * 0.45, 0, 0]}
            visible={false}
            material={beamMat}
          >
            <cylinderGeometry args={[0.04, 0.08, 2.2, 6]} />
          </mesh>
        </group>
      ))}

      <instancedMesh
        ref={carriedLogsMeshRef}
        args={[assets.logGeometry, assets.stumpAndLogMaterial, MAX_DRONES]}
        castShadow
      />
    </group>
  );
}
