import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTreeAssets, windUniforms } from '../assets/treeGeometries';
import { TOTAL_CHUNKS, TreeSpecies, TreeState } from '../config/constants';
import { type ChunkSpeciesBuckets, type ForestData, getForestData } from '../engine/forestData';
import { worldSim } from '../engine/worldSim';
import { useGameStore } from '../store/gameStore';

interface SpeciesPalette {
  barkDark: THREE.Color;
  barkLight: THREE.Color;
  canopyDark: THREE.Color;
  canopyLight: THREE.Color;
  stumpTint: THREE.Color;
  maxHeight: number;
  maxRadius: number;
}

export const SPECIES_PALETTES: Record<TreeSpecies, SpeciesPalette> = {
  [TreeSpecies.Pine]: {
    barkDark: new THREE.Color('#4a3525'),
    barkLight: new THREE.Color('#634732'),
    canopyDark: new THREE.Color('#284b2c'),
    canopyLight: new THREE.Color('#3f6b3a'),
    stumpTint: new THREE.Color('#9e8670'),
    maxHeight: 11.5,
    maxRadius: 3.0,
  },
  [TreeSpecies.Oak]: {
    barkDark: new THREE.Color('#5a4838'),
    barkLight: new THREE.Color('#7a6552'),
    canopyDark: new THREE.Color('#40662a'),
    canopyLight: new THREE.Color('#6a8e38'),
    stumpTint: new THREE.Color('#b09a82'),
    maxHeight: 11.5,
    maxRadius: 3.8,
  },
  [TreeSpecies.Redwood]: {
    barkDark: new THREE.Color('#5a2d1d'),
    barkLight: new THREE.Color('#7a3e28'),
    canopyDark: new THREE.Color('#1f4024'),
    canopyLight: new THREE.Color('#325b31'),
    stumpTint: new THREE.Color('#a86b54'),
    maxHeight: 36.0,
    maxRadius: 6.5,
  },
};

interface ChunkMeshRefs {
  trunk: THREE.InstancedMesh | null;
  canopy: THREE.InstancedMesh | null;
  stump: THREE.InstancedMesh | null;
}

type ChunkRegistry = ChunkMeshRefs[][]; // [chunkId][species]

const _dummy = new THREE.Object3D();
const _zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
const _color = new THREE.Color();

interface ChunkSpeciesPairProps {
  forest: ForestData;
  forestRevision: number;
  chunkId: number;
  speciesId: TreeSpecies;
  indices: Int32Array;
  trunkGeo: THREE.BufferGeometry;
  canopyGeo: THREE.BufferGeometry;
  stumpGeo: THREE.BufferGeometry;
  barkMat: THREE.MeshStandardMaterial;
  canopyMat: THREE.MeshStandardMaterial;
  stumpMat: THREE.MeshStandardMaterial;
  registry: React.MutableRefObject<ChunkRegistry>;
}

function ChunkSpeciesPair({
  forest,
  forestRevision,
  chunkId,
  speciesId,
  indices,
  trunkGeo,
  canopyGeo,
  stumpGeo,
  barkMat,
  canopyMat,
  stumpMat,
  registry,
}: ChunkSpeciesPairProps) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const stumpRef = useRef<THREE.InstancedMesh>(null);
  const count = indices.length;

  useLayoutEffect(() => {
    const trunkMesh = trunkRef.current;
    const canopyMesh = canopyRef.current;
    const stumpMesh = stumpRef.current;
    if (!trunkMesh || !canopyMesh || !stumpMesh || count === 0) return;

    registry.current[chunkId][speciesId] = {
      trunk: trunkMesh,
      canopy: canopyMesh,
      stump: stumpMesh,
    };

    const palette = SPECIES_PALETTES[speciesId];
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < count; i++) {
      const idx = indices[i];
      const x = forest.posX[idx];
      const y = forest.posY[idx];
      const z = forest.posZ[idx];
      const s = forest.scale[idx];
      const isAlive = forest.state[idx] === TreeState.Alive;

      _dummy.position.set(x, y, z);
      _dummy.rotation.set(forest.tiltX[idx], forest.rotY[idx], forest.tiltZ[idx]);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();

      if (isAlive) {
        trunkMesh.setMatrixAt(i, _dummy.matrix);
        canopyMesh.setMatrixAt(i, _dummy.matrix);
        stumpMesh.setMatrixAt(i, _zeroMatrix);
      } else {
        trunkMesh.setMatrixAt(i, _zeroMatrix);
        canopyMesh.setMatrixAt(i, _zeroMatrix);
        stumpMesh.setMatrixAt(i, _dummy.matrix);
      }

      const tint = forest.colorTint[idx];
      _color.copy(palette.barkDark).lerp(palette.barkLight, tint);
      trunkMesh.setColorAt(i, _color);

      _color.copy(palette.canopyDark).lerp(palette.canopyLight, tint);
      canopyMesh.setColorAt(i, _color);

      stumpMesh.setColorAt(i, palette.stumpTint);

      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    stumpMesh.instanceMatrix.needsUpdate = true;
    if (trunkMesh.instanceColor) trunkMesh.instanceColor.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
    if (stumpMesh.instanceColor) stumpMesh.instanceColor.needsUpdate = true;

    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY + palette.maxHeight) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const dx = (maxX - minX) * 0.5 + palette.maxRadius;
    const dy = (maxY - minY + palette.maxHeight) * 0.5 + 2.0;
    const dz = (maxZ - minZ) * 0.5 + palette.maxRadius;
    const radius = Math.hypot(dx, dy, dz);

    const sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius);
    trunkMesh.boundingSphere = sphere.clone();
    canopyMesh.boundingSphere = sphere.clone();
    stumpMesh.boundingSphere = sphere.clone();

    return () => {
      registry.current[chunkId][speciesId] = { trunk: null, canopy: null, stump: null };
    };
  }, [forest, forestRevision, chunkId, speciesId, indices, count, registry]);

  if (count === 0) return null;

  return (
    <>
      <instancedMesh
        ref={trunkRef}
        args={[trunkGeo, barkMat, count]}
        castShadow
        receiveShadow
        frustumCulled
      />
      <instancedMesh
        ref={canopyRef}
        args={[canopyGeo, canopyMat, count]}
        castShadow
        receiveShadow
        frustumCulled
      />
      <instancedMesh
        ref={stumpRef}
        args={[stumpGeo, stumpMat, count]}
        castShadow
        receiveShadow
        frustumCulled
      />
    </>
  );
}

interface ForestChunkProps {
  forest: ForestData;
  forestRevision: number;
  chunk: ChunkSpeciesBuckets;
  registry: React.MutableRefObject<ChunkRegistry>;
}

function ForestChunk({ forest, forestRevision, chunk, registry }: ForestChunkProps) {
  const assets = useMemo(() => getTreeAssets(), []);

  return (
    <group name={`forest-chunk-${chunk.cx}-${chunk.cz}`}>
      <ChunkSpeciesPair
        forest={forest}
        forestRevision={forestRevision}
        chunkId={chunk.chunkId}
        speciesId={TreeSpecies.Pine}
        indices={chunk.pine}
        trunkGeo={assets.pine.trunk}
        canopyGeo={assets.pine.canopy}
        stumpGeo={assets.pine.stump}
        barkMat={assets.pineBarkMaterial}
        canopyMat={assets.pineCanopyMaterial}
        stumpMat={assets.stumpAndLogMaterial}
        registry={registry}
      />
      <ChunkSpeciesPair
        forest={forest}
        forestRevision={forestRevision}
        chunkId={chunk.chunkId}
        speciesId={TreeSpecies.Oak}
        indices={chunk.oak}
        trunkGeo={assets.oak.trunk}
        canopyGeo={assets.oak.canopy}
        stumpGeo={assets.oak.stump}
        barkMat={assets.oakBarkMaterial}
        canopyMat={assets.oakCanopyMaterial}
        stumpMat={assets.stumpAndLogMaterial}
        registry={registry}
      />
      <ChunkSpeciesPair
        forest={forest}
        forestRevision={forestRevision}
        chunkId={chunk.chunkId}
        speciesId={TreeSpecies.Redwood}
        indices={chunk.redwood}
        trunkGeo={assets.redwood.trunk}
        canopyGeo={assets.redwood.canopy}
        stumpGeo={assets.redwood.stump}
        barkMat={assets.redwoodBarkMaterial}
        canopyMat={assets.redwoodCanopyMaterial}
        stumpMat={assets.stumpAndLogMaterial}
        registry={registry}
      />
    </group>
  );
}

export function ForestRenderer() {
  const forest = useMemo(() => getForestData(), []);
  const forestRevision = useGameStore((s) => s.forestRevision);
  const registryRef = useRef<ChunkRegistry>(
    Array.from({ length: TOTAL_CHUNKS }, () => [
      { trunk: null, canopy: null, stump: null },
      { trunk: null, canopy: null, stump: null },
      { trunk: null, canopy: null, stump: null },
    ])
  );

  useFrame((state, delta) => {
    windUniforms.uTime.value = state.clock.elapsedTime;

    // 1. Process felled trees: hide standing trunk+canopy and reveal 3D stump
    if (worldSim.felledQueue.length > 0) {
      for (let q = 0; q < worldSim.felledQueue.length; q++) {
        const idx = worldSim.felledQueue[q];
        const cid = forest.chunkId[idx];
        const sp = forest.species[idx] as TreeSpecies;
        const lIdx = forest.localIdx[idx];
        const pair = registryRef.current[cid]?.[sp];
        if (!pair || !pair.trunk || !pair.canopy || !pair.stump) continue;

        pair.trunk.setMatrixAt(lIdx, _zeroMatrix);
        pair.canopy.setMatrixAt(lIdx, _zeroMatrix);

        _dummy.position.set(forest.posX[idx], forest.posY[idx], forest.posZ[idx]);
        _dummy.rotation.set(0, forest.rotY[idx], 0);
        _dummy.scale.setScalar(forest.scale[idx]);
        _dummy.updateMatrix();
        pair.stump.setMatrixAt(lIdx, _dummy.matrix);

        pair.trunk.instanceMatrix.needsUpdate = true;
        pair.canopy.instanceMatrix.needsUpdate = true;
        pair.stump.instanceMatrix.needsUpdate = true;
      }
      worldSim.felledQueue.length = 0;
    }

    // 2. Process impact shake on chopped trees (zero React state)
    if (worldSim.shakingTrees.size > 0) {
      for (const [idx, remaining] of worldSim.shakingTrees.entries()) {
        const next = remaining - delta;
        const cid = forest.chunkId[idx];
        const sp = forest.species[idx] as TreeSpecies;
        const lIdx = forest.localIdx[idx];
        const pair = registryRef.current[cid]?.[sp];

        if (!pair || !pair.trunk || !pair.canopy || forest.state[idx] !== TreeState.Alive) {
          worldSim.shakingTrees.delete(idx);
          continue;
        }

        _dummy.position.set(forest.posX[idx], forest.posY[idx], forest.posZ[idx]);
        if (next <= 0) {
          _dummy.rotation.set(forest.tiltX[idx], forest.rotY[idx], forest.tiltZ[idx]);
          worldSim.shakingTrees.delete(idx);
        } else {
          const amp = (next / 0.24) * 0.085;
          const wobble = Math.sin(next * 52) * amp;
          _dummy.rotation.set(forest.tiltX[idx] + wobble, forest.rotY[idx], forest.tiltZ[idx] + wobble * 0.6);
          worldSim.shakingTrees.set(idx, next);
        }
        _dummy.scale.setScalar(forest.scale[idx]);
        _dummy.updateMatrix();

        pair.trunk.setMatrixAt(lIdx, _dummy.matrix);
        pair.canopy.setMatrixAt(lIdx, _dummy.matrix);
        pair.trunk.instanceMatrix.needsUpdate = true;
        pair.canopy.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group name="forest-10k-root">
      {forest.chunks.map((chunk) => (
        <ForestChunk
          key={chunk.chunkId}
          forest={forest}
          forestRevision={forestRevision}
          chunk={chunk}
          registry={registryRef}
        />
      ))}
    </group>
  );
}
