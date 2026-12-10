import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTreeAssets, windUniforms } from '../assets/treeGeometries';
import { type ChunkSpeciesBuckets, type ForestData, getForestData } from '../engine/forestData';

interface SpeciesPalette {
  barkDark: THREE.Color;
  barkLight: THREE.Color;
  canopyDark: THREE.Color;
  canopyLight: THREE.Color;
  maxHeight: number;
  maxRadius: number;
}

const PALETTES: Record<'pine' | 'oak' | 'redwood', SpeciesPalette> = {
  pine: {
    barkDark: new THREE.Color('#4a3525'),
    barkLight: new THREE.Color('#634732'),
    canopyDark: new THREE.Color('#284b2c'),
    canopyLight: new THREE.Color('#3f6b3a'),
    maxHeight: 11.5,
    maxRadius: 3.0,
  },
  oak: {
    barkDark: new THREE.Color('#5a4838'),
    barkLight: new THREE.Color('#7a6552'),
    canopyDark: new THREE.Color('#40662a'),
    canopyLight: new THREE.Color('#6a8e38'),
    maxHeight: 11.5,
    maxRadius: 3.8,
  },
  redwood: {
    barkDark: new THREE.Color('#5a2d1d'),
    barkLight: new THREE.Color('#7a3e28'),
    canopyDark: new THREE.Color('#1f4024'),
    canopyLight: new THREE.Color('#325b31'),
    maxHeight: 36.0,
    maxRadius: 6.5,
  },
};

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface ChunkSpeciesPairProps {
  forest: ForestData;
  indices: Int32Array;
  speciesKey: 'pine' | 'oak' | 'redwood';
  trunkGeo: THREE.BufferGeometry;
  canopyGeo: THREE.BufferGeometry;
  barkMat: THREE.MeshStandardMaterial;
  canopyMat: THREE.MeshStandardMaterial;
}

function ChunkSpeciesPair({
  forest,
  indices,
  speciesKey,
  trunkGeo,
  canopyGeo,
  barkMat,
  canopyMat,
}: ChunkSpeciesPairProps) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const count = indices.length;

  useLayoutEffect(() => {
    const trunkMesh = trunkRef.current;
    const canopyMesh = canopyRef.current;
    if (!trunkMesh || !canopyMesh || count === 0) return;

    const palette = PALETTES[speciesKey];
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

      _dummy.position.set(x, y, z);
      _dummy.rotation.set(forest.tiltX[idx], forest.rotY[idx], forest.tiltZ[idx]);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();

      trunkMesh.setMatrixAt(i, _dummy.matrix);
      canopyMesh.setMatrixAt(i, _dummy.matrix);

      const tint = forest.colorTint[idx];
      _color.copy(palette.barkDark).lerp(palette.barkLight, tint);
      trunkMesh.setColorAt(i, _color);

      _color.copy(palette.canopyDark).lerp(palette.canopyLight, tint);
      canopyMesh.setColorAt(i, _color);

      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    if (trunkMesh.instanceColor) trunkMesh.instanceColor.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;

    // Precompute exact world-space boundingSphere so Three.js frustum culling discards off-screen chunks
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY + palette.maxHeight) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const dx = (maxX - minX) * 0.5 + palette.maxRadius;
    const dy = (maxY - minY + palette.maxHeight) * 0.5 + 2.0;
    const dz = (maxZ - minZ) * 0.5 + palette.maxRadius;
    const radius = Math.hypot(dx, dy, dz);

    trunkMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius);
    canopyMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), radius);
  }, [forest, indices, speciesKey, count]);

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
    </>
  );
}

interface ForestChunkProps {
  forest: ForestData;
  chunk: ChunkSpeciesBuckets;
}

function ForestChunk({ forest, chunk }: ForestChunkProps) {
  const assets = useMemo(() => getTreeAssets(), []);

  return (
    <group name={`forest-chunk-${chunk.cx}-${chunk.cz}`}>
      <ChunkSpeciesPair
        forest={forest}
        indices={chunk.pine}
        speciesKey="pine"
        trunkGeo={assets.pine.trunk}
        canopyGeo={assets.pine.canopy}
        barkMat={assets.barkMaterial}
        canopyMat={assets.pineCanopyMaterial}
      />
      <ChunkSpeciesPair
        forest={forest}
        indices={chunk.oak}
        speciesKey="oak"
        trunkGeo={assets.oak.trunk}
        canopyGeo={assets.oak.canopy}
        barkMat={assets.barkMaterial}
        canopyMat={assets.oakCanopyMaterial}
      />
      <ChunkSpeciesPair
        forest={forest}
        indices={chunk.redwood}
        speciesKey="redwood"
        trunkGeo={assets.redwood.trunk}
        canopyGeo={assets.redwood.canopy}
        barkMat={assets.barkMaterial}
        canopyMat={assets.redwoodCanopyMaterial}
      />
    </group>
  );
}

export function ForestRenderer() {
  const forest = useMemo(() => getForestData(), []);

  // Update shared wind shader time without any React state mutation
  useFrame((state) => {
    windUniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <group name="forest-10k-root">
      {forest.chunks.map((chunk) => (
        <ForestChunk key={chunk.chunkId} forest={forest} chunk={chunk} />
      ))}
    </group>
  );
}
