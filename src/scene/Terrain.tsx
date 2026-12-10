import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CLEARING_RADIUS, HALF_WORLD, WORLD_SIZE } from '../config/constants';
import { getTerrainGradient, getTerrainHeight } from '../engine/terrainMath';

const TERRAIN_SEGMENTS = 180;
const SKIRT_SEGMENTS = 80;
const SKIRT_DEPTH = 34;

const GRASS_TUFT_COUNT = 1200;
const ROCK_COUNT = 360;
const TWIG_COUNT = 420;

function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * High-resolution 512x512 seamless procedural PBR ground detail albedo + normal map
 * with 16x anisotropic filtering and trilinear mipmaps for razor-sharp distance clarity.
 */
function createGroundDetailTextures(): {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
} {
  const size = 512;
  const colorData = new Uint8Array(size * size * 4);
  const heightField = new Float32Array(size * size);
  const normalData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const coarse = hash2d(x >> 3, y >> 3, 19);
      const mid = hash2d(x >> 2, y >> 2, 43);
      const fine = hash2d(x >> 1, y >> 1, 89);
      const pebble = hash2d(x, y, 137) > 0.965 ? 0.25 : 0;
      const needle = Math.sin((x * 0.35 + y * 0.22) * 0.9) * Math.cos((x * 0.18 - y * 0.41) * 0.7) * 0.08;

      const h = Math.max(0, Math.min(1, coarse * 0.38 + mid * 0.32 + fine * 0.22 + pebble + needle));
      heightField[y * size + x] = h;

      // Neutral-warm detail albedo multiplied by vertexColors (keeps biome palette rich, never washed out)
      const lum = 0.74 + h * 0.26;
      const warm = (coarse - 0.5) * 0.05;
      const idx = (y * size + x) * 4;
      colorData[idx] = Math.round(Math.min(1, lum + warm) * 255);
      colorData[idx + 1] = Math.round(Math.min(1, lum + 0.01) * 255);
      colorData[idx + 2] = Math.round(Math.min(1, lum - warm * 0.7) * 255);
      colorData[idx + 3] = 255;
    }
  }

  const sample = (x: number, y: number) =>
    heightField[(((y % size) + size) % size) * size + (((x % size) + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * 2.1;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * 2.1;
      const nz = 1.0;
      const len = Math.hypot(dx, dy, nz);
      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 16;
  map.repeat.set(56, 56);
  map.needsUpdate = true;

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.anisotropy = 16;
  normalMap.repeat.set(56, 56);
  normalMap.needsUpdate = true;

  return { map, normalMap };
}

function buildTerrainGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cClearing = new THREE.Color('#967f60');
  const cClearingEdge = new THREE.Color('#747047');
  const cPineFloor = new THREE.Color('#475d31');
  const cOakFloor = new THREE.Color('#3f5b2c');
  const cRedwoodFloor = new THREE.Color('#324224');
  const cSlopeRock = new THREE.Color('#64635d');
  const tmp = new THREE.Color();
  const grad = { dhdx: 0, dhdz: 0, slope: 0 };

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const r = Math.hypot(x, z);
    const noise =
      Math.sin(x * 0.09) * Math.cos(z * 0.11) * 0.04 +
      Math.sin(x * 0.23 + z * 0.19) * 0.02;

    if (r < CLEARING_RADIUS - 1.5) {
      tmp.copy(cClearing);
    } else if (r < CLEARING_RADIUS + 8) {
      const t = (r - (CLEARING_RADIUS - 1.5)) / 9.5;
      tmp.copy(cClearing).lerp(cClearingEdge, t);
    } else if (r < 118) {
      const t = Math.min(1, (r - (CLEARING_RADIUS + 8)) / 24);
      tmp.copy(cClearingEdge).lerp(cPineFloor, t);
    } else if (r < 182) {
      const t = (r - 118) / 64;
      tmp.copy(cPineFloor).lerp(cOakFloor, t);
    } else {
      const t = Math.min(1, (r - 182) / 55);
      tmp.copy(cOakFloor).lerp(cRedwoodFloor, t);
    }

    // Subtle rocky soil blend on steeper hillsides
    getTerrainGradient(x, z, grad);
    if (grad.slope > 0.14) {
      const rockT = Math.min(0.42, (grad.slope - 0.14) * 1.8);
      tmp.lerp(cSlopeRock, rockT);
    }

    const heightShade = Math.max(-0.06, Math.min(0.06, y * 0.0055)) + noise;
    colors[i * 3] = Math.max(0, Math.min(1, tmp.r + heightShade));
    colors[i * 3 + 1] = Math.max(0, Math.min(1, tmp.g + heightShade));
    colors[i * 3 + 2] = Math.max(0, Math.min(1, tmp.b + heightShade * 0.8));
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildRockySkirtGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  const addWall = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    outX: number,
    outZ: number
  ) => {
    const baseVertex = positions.length / 3;
    for (let i = 0; i <= SKIRT_SEGMENTS; i++) {
      const t = i / SKIRT_SEGMENTS;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const topY = getTerrainHeight(x, z);

      const crag = 4.5 + Math.sin(t * Math.PI * 19) * 1.4 + Math.cos(t * Math.PI * 31) * 0.8;
      const botX = x + outX * crag;
      const botZ = z + outZ * crag;
      const botY = -SKIRT_DEPTH;

      positions.push(x, topY, z);
      positions.push(botX, botY, botZ);
    }

    for (let i = 0; i < SKIRT_SEGMENTS; i++) {
      const a = baseVertex + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c);
      indices.push(c, b, d);
    }
  };

  addWall(-HALF_WORLD, -HALF_WORLD, HALF_WORLD, -HALF_WORLD, 0, -1);
  addWall(HALF_WORLD, -HALF_WORLD, HALF_WORLD, HALF_WORLD, 1, 0);
  addWall(HALF_WORLD, HALF_WORLD, -HALF_WORLD, HALF_WORLD, 0, 1);
  addWall(-HALF_WORLD, HALF_WORLD, -HALF_WORLD, -HALF_WORLD, -1, 0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function Terrain() {
  const terrainGeo = useMemo(() => buildTerrainGeometry(), []);
  const skirtGeo = useMemo(() => buildRockySkirtGeometry(), []);
  const groundTex = useMemo(() => createGroundDetailTextures(), []);

  const grassRef = useRef<THREE.InstancedMesh>(null);
  const rocksRef = useRef<THREE.InstancedMesh>(null);
  const twigsRef = useRef<THREE.InstancedMesh>(null);

  const detailAssets = useMemo(() => {
    const grassGeo = new THREE.ConeGeometry(0.18, 0.55, 4);
    grassGeo.translate(0, 0.25, 0);
    const rockGeo = new THREE.DodecahedronGeometry(0.45, 0);
    const twigGeo = new THREE.CylinderGeometry(0.025, 0.04, 0.85, 5);
    twigGeo.rotateZ(Math.PI / 2);

    const grassMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.2,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.93,
      metalness: 0.02,
      envMapIntensity: 0.22,
      flatShading: true,
    });
    const twigMat = new THREE.MeshStandardMaterial({
      color: '#5a422f',
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    return { grassGeo, rockGeo, twigGeo, grassMat, rockMat, twigMat };
  }, []);

  useEffect(() => {
    return () => {
      terrainGeo.dispose();
      skirtGeo.dispose();
      groundTex.map.dispose();
      groundTex.normalMap.dispose();
      detailAssets.grassGeo.dispose();
      detailAssets.rockGeo.dispose();
      detailAssets.twigGeo.dispose();
      detailAssets.grassMat.dispose();
      detailAssets.rockMat.dispose();
      detailAssets.twigMat.dispose();
    };
  }, [terrainGeo, skirtGeo, groundTex, detailAssets]);

  // Populate static environmental ground details once (single draw call per layer, zero useFrame cost)
  useLayoutEffect(() => {
    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const scale = new THREE.Vector3();
    const col = new THREE.Color();

    const grass = grassRef.current;
    if (grass) {
      const cA = new THREE.Color('#3b5c28');
      const cB = new THREE.Color('#5f7d34');
      for (let i = 0; i < GRASS_TUFT_COUNT; i++) {
        const angle = hash2d(i, 1, 301) * Math.PI * 2;
        const radius = CLEARING_RADIUS - 2 + Math.pow(hash2d(i, 2, 301), 0.68) * (HALF_WORLD - CLEARING_RADIUS - 12);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const y = getTerrainHeight(x, z);
        const s = 0.7 + hash2d(i, 3, 301) * 1.05;
        pos.set(x, y - 0.04, z);
        euler.set((hash2d(i, 4, 301) - 0.5) * 0.28, hash2d(i, 5, 301) * Math.PI * 2, (hash2d(i, 6, 301) - 0.5) * 0.28);
        quat.setFromEuler(euler);
        scale.set(s * 1.15, s, s * 1.15);
        mat.compose(pos, quat, scale);
        grass.setMatrixAt(i, mat);
        col.copy(cA).lerp(cB, hash2d(i, 7, 301));
        grass.setColorAt(i, col);
      }
      grass.instanceMatrix.needsUpdate = true;
      if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
      grass.computeBoundingSphere();
    }

    const rocks = rocksRef.current;
    if (rocks) {
      const rDark = new THREE.Color('#5a5d60');
      const rMoss = new THREE.Color('#66705d');
      for (let i = 0; i < ROCK_COUNT; i++) {
        const angle = hash2d(i, 1, 509) * Math.PI * 2;
        const radius = CLEARING_RADIUS + 1.5 + Math.pow(hash2d(i, 2, 509), 0.7) * (HALF_WORLD - CLEARING_RADIUS - 14);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const y = getTerrainHeight(x, z);
        const sx = 0.55 + hash2d(i, 3, 509) * 1.45;
        const sy = 0.35 + hash2d(i, 4, 509) * 0.85;
        const sz = 0.55 + hash2d(i, 5, 509) * 1.45;
        pos.set(x, y + sy * 0.14, z);
        euler.set(hash2d(i, 6, 509) * 1.5, hash2d(i, 7, 509) * Math.PI * 2, hash2d(i, 8, 509) * 1.5);
        quat.setFromEuler(euler);
        scale.set(sx, sy, sz);
        mat.compose(pos, quat, scale);
        rocks.setMatrixAt(i, mat);
        col.copy(rDark).lerp(rMoss, hash2d(i, 9, 509));
        rocks.setColorAt(i, col);
      }
      rocks.instanceMatrix.needsUpdate = true;
      if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
      rocks.computeBoundingSphere();
    }

    const twigs = twigsRef.current;
    if (twigs) {
      for (let i = 0; i < TWIG_COUNT; i++) {
        const angle = hash2d(i, 1, 733) * Math.PI * 2;
        const radius = CLEARING_RADIUS + 2 + Math.pow(hash2d(i, 2, 733), 0.72) * (HALF_WORLD - CLEARING_RADIUS - 16);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const y = getTerrainHeight(x, z);
        const s = 0.65 + hash2d(i, 3, 733) * 0.9;
        pos.set(x, y + 0.03, z);
        euler.set(0, hash2d(i, 4, 733) * Math.PI * 2, (hash2d(i, 5, 733) - 0.5) * 0.14);
        quat.setFromEuler(euler);
        scale.set(s, s, s);
        mat.compose(pos, quat, scale);
        twigs.setMatrixAt(i, mat);
      }
      twigs.instanceMatrix.needsUpdate = true;
      twigs.computeBoundingSphere();
    }
  }, []);

  return (
    <group name="terrain-root">
      <mesh geometry={terrainGeo} receiveShadow>
        <meshStandardMaterial
          vertexColors
          map={groundTex.map}
          normalMap={groundTex.normalMap}
          normalScale={new THREE.Vector2(0.55, 0.55)}
          roughness={0.96}
          metalness={0.0}
          envMapIntensity={0.22}
        />
      </mesh>
      <mesh geometry={skirtGeo} receiveShadow>
        <meshStandardMaterial
          color="#555a5e"
          roughness={0.95}
          metalness={0.0}
          envMapIntensity={0.18}
          flatShading
        />
      </mesh>

      {/* Lightweight Static Environmental Ground Details (3 single-draw-call InstancedMeshes) */}
      <instancedMesh
        ref={grassRef}
        args={[detailAssets.grassGeo, detailAssets.grassMat, GRASS_TUFT_COUNT]}
        receiveShadow
      />
      <instancedMesh
        ref={rocksRef}
        args={[detailAssets.rockGeo, detailAssets.rockMat, ROCK_COUNT]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={twigsRef}
        args={[detailAssets.twigGeo, detailAssets.twigMat, TWIG_COUNT]}
        receiveShadow
      />
    </group>
  );
}
