import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BARK_PBR, FOLIAGE_PBR, TreeSpecies } from '../config/constants';

export interface SpeciesPalette {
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

export const LOG_TINTS: Record<TreeSpecies, THREE.Color> = {
  [TreeSpecies.Pine]: new THREE.Color('#9a7d63'),
  [TreeSpecies.Oak]: new THREE.Color('#b09474'),
  [TreeSpecies.Redwood]: new THREE.Color('#b56348'),
};

export const LOG_SCALES: Record<TreeSpecies, [number, number, number]> = {
  [TreeSpecies.Pine]: [0.95, 0.95, 0.95],
  [TreeSpecies.Oak]: [1.02, 1.12, 1.12],
  [TreeSpecies.Redwood]: [1.18, 1.38, 1.38],
};

export const windUniforms = {
  uTime: { value: 0 },
};

// =============================================================================
// Procedural Canvas PBR Textures (Bark Albedo + Normal Maps, Foliage Clusters)
// =============================================================================
function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function buildNormalMapFromHeight(heightField: Float32Array, size: number, strength: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightField[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const nz = 1.0;
      const len = Math.hypot(dx, dy, nz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 16;
  tex.needsUpdate = true;
  return tex;
}

function createBarkTextures(
  species: 'pine' | 'oak' | 'redwood'
): { map: THREE.DataTexture; normalMap: THREE.DataTexture } {
  const size = 512;
  const colorData = new Uint8Array(size * size * 4);
  const heightField = new Float32Array(size * size);

  const seed = species === 'pine' ? 11 : species === 'oak' ? 29 : 53;
  const furrowFreq = species === 'redwood' ? 14 : species === 'pine' ? 20 : 16;
  const knotCount = species === 'pine' ? 7 : species === 'oak' ? 5 : 4;

  // Deterministic bark knots
  const knots: Array<{ kx: number; ky: number; r: number }> = [];
  for (let k = 0; k < knotCount; k++) {
    knots.push({
      kx: hash2d(k, 1, seed) * size,
      ky: hash2d(k, 2, seed) * size,
      r: 4 + hash2d(k, 3, seed) * 5,
    });
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;

      // Vertical bark furrows with organic wobble
      const wobble = Math.sin(v * Math.PI * 4 + u * Math.PI * 2) * 0.045;
      const furrow = Math.sin((u + wobble) * Math.PI * furrowFreq);
      const subFurrow = Math.cos((u * 2.1 - wobble) * Math.PI * furrowFreq * 0.7 + v * 6.28);
      const grain = (hash2d(x, y >> 1, seed) - 0.5) * 0.28;

      let h = 0.5 + furrow * 0.28 + subFurrow * 0.12 + grain;

      // Cross-cracks for oak bark
      if (species === 'oak') {
        const crack = Math.sin(v * Math.PI * 18 + Math.sin(u * Math.PI * 6) * 2.0);
        h += crack * 0.09;
      }

      // Dark organic knots
      let knotShade = 0;
      for (let k = 0; k < knots.length; k++) {
        const dx = Math.min(Math.abs(x - knots[k].kx), size - Math.abs(x - knots[k].kx));
        const dy = Math.min(Math.abs(y - knots[k].ky), size - Math.abs(y - knots[k].ky));
        const d = Math.hypot(dx * 1.4, dy * 0.85);
        if (d < knots[k].r) {
          const t = 1 - d / knots[k].r;
          knotShade = Math.max(knotShade, t * 0.35);
          h -= t * 0.22;
        }
      }

      const clampedH = Math.max(0, Math.min(1, h));
      heightField[y * size + x] = clampedH;

      // High-contrast neutral-warm grayscale albedo (multiplied by species instanceColor!)
      const lum = Math.max(0.42, Math.min(1.0, 0.58 + clampedH * 0.42 - knotShade));
      const idx = (y * size + x) * 4;
      colorData[idx] = Math.round(lum * 255);
      colorData[idx + 1] = Math.round(lum * 0.96 * 255);
      colorData[idx + 2] = Math.round(lum * 0.9 * 255);
      colorData[idx + 3] = 255;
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
  map.repeat.set(2, species === 'redwood' ? 5 : 2);
  map.needsUpdate = true;

  const normalMap = buildNormalMapFromHeight(heightField, size, species === 'redwood' ? 3.8 : 3.1);
  normalMap.repeat.set(2, species === 'redwood' ? 5 : 2);

  return { map, normalMap };
}

function createFoliageTextures(
  kind: 'needle' | 'leaf'
): { map: THREE.DataTexture; normalMap: THREE.DataTexture } {
  const size = 256;
  const colorData = new Uint8Array(size * size * 4);
  const heightField = new Float32Array(size * size);
  const seed = kind === 'needle' ? 71 : 97;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const coarse = hash2d(x >> 2, y >> 2, seed);
      const fine = hash2d(x >> 1, y >> 1, seed + 13);
      const streak =
        kind === 'needle'
          ? Math.sin((x * 0.45 + y * 0.15) * 0.8) * 0.12
          : Math.sin(x * 0.25) * Math.cos(y * 0.25) * 0.14;

      const h = Math.max(0, Math.min(1, coarse * 0.5 + fine * 0.35 + 0.15 + streak));
      heightField[y * size + x] = h;

      // Dappled leaf/needle shading multiplied by instanceColor (never white/plastic!)
      const shade = 0.68 + h * 0.32;
      const warmShift = (coarse - 0.5) * 0.06;
      const idx = (y * size + x) * 4;
      colorData[idx] = Math.round(Math.min(1, shade + warmShift) * 255);
      colorData[idx + 1] = Math.round(Math.min(1, shade + 0.03) * 255);
      colorData[idx + 2] = Math.round(Math.min(1, shade - warmShift * 0.5) * 255);
      colorData[idx + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;
  map.repeat.set(2, 2);
  map.needsUpdate = true;

  const normalMap = buildNormalMapFromHeight(heightField, size, 1.6);
  normalMap.repeat.set(2, 2);

  return { map, normalMap };
}

// =============================================================================
// Geometry Builders (preserving UVs + organic canopy branch stratification)
// =============================================================================
function prepPartKeepUV(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

function prepPartNoUV(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (nonIndexed.getAttribute('uv')) {
    nonIndexed.deleteAttribute('uv');
  }
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

function perturbConiferTier(geo: THREE.ConeGeometry, seed: number, amp: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.25) {
      const ang = Math.atan2(z, x);
      const bough = Math.sin(ang * 5 + seed) * amp + Math.cos(ang * 3 - seed * 1.7) * amp * 0.55;
      const scale = 1 + bough;
      pos.setXYZ(i, x * scale, y - Math.abs(bough) * 0.28, z * scale);
    }
  }
  pos.needsUpdate = true;
}

function perturbLeafCluster(geo: THREE.IcosahedronGeometry, seed: number, amp: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = Math.sin(x * 2.3 + seed) * Math.cos(y * 2.7 - seed) * Math.sin(z * 2.1 + seed);
    const s = 1 + n * amp;
    pos.setXYZ(i, x * s, y * s, z * s);
  }
  pos.needsUpdate = true;
}

function addUniformVertexColor(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const clean = prepPartNoUV(geo);
  const count = clean.attributes.position.count;
  const color = new THREE.Color(hex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  clean.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return clean;
}

function createStumpGeometry(radiusTop: number, radiusBottom: number, height: number): THREE.BufferGeometry {
  const bark = new THREE.CylinderGeometry(radiusTop, radiusBottom, height + 0.35, 14, 1, false);
  bark.translate(0, (height - 0.35) * 0.5, 0);

  const cutCap = new THREE.CylinderGeometry(radiusTop * 0.86, radiusTop * 0.86, 0.05, 14);
  cutCap.translate(0, height + 0.01, 0);

  const merged = mergeGeometries(
    [addUniformVertexColor(bark, 0x8f745c), addUniformVertexColor(cutCap, 0xe8cca3)],
    false
  );
  bark.dispose();
  cutCap.dispose();
  return merged;
}

function createLogGeometry(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.2, 0.22, 1.48, 12);
  body.rotateZ(Math.PI / 2);

  const capL = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12);
  capL.rotateZ(Math.PI / 2);
  capL.translate(-0.74, 0, 0);

  const capR = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12);
  capR.rotateZ(Math.PI / 2);
  capR.translate(0.74, 0, 0);

  const merged = mergeGeometries(
    [
      addUniformVertexColor(body, 0x8c7058),
      addUniformVertexColor(capL, 0xebd1aa),
      addUniformVertexColor(capR, 0xebd1aa),
    ],
    false
  );
  body.dispose();
  capL.dispose();
  capR.dispose();
  return merged;
}

function createPineGeometries(): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  stump: THREE.BufferGeometry;
} {
  const trunkPart = new THREE.CylinderGeometry(0.13, 0.35, 3.8, 12);
  trunkPart.translate(0, 1.6, 0);

  // 4 organically perturbed bough tiers with smoother radial segmentation
  const c1 = new THREE.ConeGeometry(2.1, 2.7, 14);
  perturbConiferTier(c1, 1.1, 0.14);
  c1.translate(0, 3.25, 0);

  const c2 = new THREE.ConeGeometry(1.75, 2.6, 14);
  perturbConiferTier(c2, 2.7, 0.13);
  c2.rotateY(0.55);
  c2.translate(0, 4.75, 0);

  const c3 = new THREE.ConeGeometry(1.32, 2.35, 12);
  perturbConiferTier(c3, 4.2, 0.12);
  c3.rotateY(1.1);
  c3.translate(0, 6.15, 0);

  const c4 = new THREE.ConeGeometry(0.82, 2.0, 12);
  perturbConiferTier(c4, 5.9, 0.1);
  c4.rotateY(1.7);
  c4.translate(0, 7.35, 0);

  const canopy = mergeGeometries(
    [prepPartKeepUV(c1), prepPartKeepUV(c2), prepPartKeepUV(c3), prepPartKeepUV(c4)],
    false
  );
  c1.dispose();
  c2.dispose();
  c3.dispose();
  c4.dispose();

  return {
    trunk: prepPartKeepUV(trunkPart),
    canopy,
    stump: createStumpGeometry(0.32, 0.44, 0.58),
  };
}

function createOakGeometries(): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  stump: THREE.BufferGeometry;
} {
  const mainTrunk = new THREE.CylinderGeometry(0.24, 0.48, 4.2, 12);
  mainTrunk.translate(0, 1.8, 0);

  const branch1 = new THREE.CylinderGeometry(0.1, 0.2, 2.0, 7);
  branch1.rotateZ(0.55);
  branch1.rotateY(0.4);
  branch1.translate(0.58, 3.65, 0.25);

  const branch2 = new THREE.CylinderGeometry(0.09, 0.18, 1.85, 7);
  branch2.rotateZ(-0.5);
  branch2.rotateY(2.4);
  branch2.translate(-0.52, 3.5, -0.3);

  const trunk = mergeGeometries(
    [prepPartKeepUV(mainTrunk), prepPartKeepUV(branch1), prepPartKeepUV(branch2)],
    false
  );
  mainTrunk.dispose();
  branch1.dispose();
  branch2.dispose();

  // 5 billowing perturbed broadleaf clusters
  const b1 = new THREE.IcosahedronGeometry(2.2, 1);
  perturbLeafCluster(b1, 1.3, 0.16);
  b1.scale(1.14, 0.86, 1.08);
  b1.translate(0, 5.55, 0);

  const b2 = new THREE.IcosahedronGeometry(1.62, 1);
  perturbLeafCluster(b2, 2.8, 0.16);
  b2.translate(1.32, 4.85, 0.68);

  const b3 = new THREE.IcosahedronGeometry(1.52, 1);
  perturbLeafCluster(b3, 4.1, 0.16);
  b3.translate(-1.22, 4.95, -0.65);

  const b4 = new THREE.IcosahedronGeometry(1.38, 1);
  perturbLeafCluster(b4, 5.5, 0.15);
  b4.translate(-0.42, 6.85, 0.58);

  const b5 = new THREE.IcosahedronGeometry(1.25, 1);
  perturbLeafCluster(b5, 7.2, 0.15);
  b5.translate(0.75, 6.45, -0.82);

  const canopy = mergeGeometries(
    [
      prepPartKeepUV(b1),
      prepPartKeepUV(b2),
      prepPartKeepUV(b3),
      prepPartKeepUV(b4),
      prepPartKeepUV(b5),
    ],
    false
  );
  b1.dispose();
  b2.dispose();
  b3.dispose();
  b4.dispose();
  b5.dispose();

  return {
    trunk,
    canopy,
    stump: createStumpGeometry(0.42, 0.58, 0.65),
  };
}

function createRedwoodGeometries(): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  stump: THREE.BufferGeometry;
} {
  const baseFlare = new THREE.CylinderGeometry(0.88, 1.42, 3.4, 10);
  baseFlare.translate(0, 1.1, 0);

  const upperTrunk = new THREE.CylinderGeometry(0.42, 0.88, 15.2, 10);
  upperTrunk.translate(0, 10.0, 0);

  const trunk = mergeGeometries([prepPartKeepUV(baseFlare), prepPartKeepUV(upperTrunk)], false);
  baseFlare.dispose();
  upperTrunk.dispose();

  // 5 towering stratified redwood crown boughs
  const t1 = new THREE.ConeGeometry(4.3, 5.2, 10);
  perturbConiferTier(t1, 1.5, 0.15);
  t1.translate(0, 12.6, 0);

  const t2 = new THREE.ConeGeometry(3.7, 5.0, 10);
  perturbConiferTier(t2, 3.1, 0.14);
  t2.rotateY(0.42);
  t2.translate(0, 15.6, 0);

  const t3 = new THREE.ConeGeometry(3.0, 4.6, 10);
  perturbConiferTier(t3, 4.8, 0.13);
  t3.rotateY(0.84);
  t3.translate(0, 18.4, 0);

  const t4 = new THREE.ConeGeometry(2.2, 4.2, 9);
  perturbConiferTier(t4, 6.2, 0.12);
  t4.rotateY(1.26);
  t4.translate(0, 21.0, 0);

  const t5 = new THREE.ConeGeometry(1.35, 3.6, 8);
  perturbConiferTier(t5, 7.9, 0.1);
  t5.rotateY(1.68);
  t5.translate(0, 23.2, 0);

  const canopy = mergeGeometries(
    [
      prepPartKeepUV(t1),
      prepPartKeepUV(t2),
      prepPartKeepUV(t3),
      prepPartKeepUV(t4),
      prepPartKeepUV(t5),
    ],
    false
  );
  t1.dispose();
  t2.dispose();
  t3.dispose();
  t4.dispose();
  t5.dispose();

  return {
    trunk,
    canopy,
    stump: createStumpGeometry(1.05, 1.42, 0.95),
  };
}

function createWindFoliageMaterial(
  swayStrength: number,
  windStartY: number,
  tex: { map: THREE.DataTexture; normalMap: THREE.DataTexture }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: FOLIAGE_PBR.roughness,
    metalness: FOLIAGE_PBR.metalness,
    envMapIntensity: FOLIAGE_PBR.envMapIntensity,
    flatShading: true,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uSwayStrength = { value: swayStrength };
    shader.uniforms.uWindStartY = { value: windStartY };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uSwayStrength;
        uniform float uWindStartY;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float windMask = max(0.0, transformed.y - uWindStartY);
        #ifdef USE_INSTANCING
          vec2 treeWorldXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 treeWorldXZ = vec2(0.0);
        #endif
        float phase = treeWorldXZ.x * 0.13 + treeWorldXZ.y * 0.17;
        float swayX = sin(uTime * 1.45 + phase) * 0.65 + sin(uTime * 2.6 + phase * 1.7) * 0.35;
        float swayZ = cos(uTime * 1.2 + phase * 1.3) * 0.6;
        transformed.x += swayX * windMask * uSwayStrength;
        transformed.z += swayZ * windMask * uSwayStrength;`
      );
  };
  mat.customProgramCacheKey = () => `foliage-wind-tex-${swayStrength}-${windStartY}`;

  return mat;
}

function createTexturedBarkMaterial(
  species: 'pine' | 'oak' | 'redwood'
): THREE.MeshStandardMaterial {
  const tex = createBarkTextures(species);
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: BARK_PBR.roughness,
    metalness: BARK_PBR.metalness,
    envMapIntensity: BARK_PBR.envMapIntensity,
    flatShading: false,
  });
}

function createStaticFoliageMaterial(tex: {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: FOLIAGE_PBR.roughness,
    metalness: FOLIAGE_PBR.metalness,
    envMapIntensity: FOLIAGE_PBR.envMapIntensity,
    flatShading: true,
  });
}

function createVertexColorWoodMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.91,
    metalness: 0.0,
    envMapIntensity: 0.22,
    flatShading: true,
  });
}

export interface TreeAssetBundle {
  pine: { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry; stump: THREE.BufferGeometry };
  oak: { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry; stump: THREE.BufferGeometry };
  redwood: { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry; stump: THREE.BufferGeometry };
  logGeometry: THREE.BufferGeometry;
  leafGeometry: THREE.BufferGeometry;
  barkMaterial: THREE.MeshStandardMaterial;
  pineBarkMaterial: THREE.MeshStandardMaterial;
  oakBarkMaterial: THREE.MeshStandardMaterial;
  redwoodBarkMaterial: THREE.MeshStandardMaterial;
  stumpAndLogMaterial: THREE.MeshStandardMaterial;
  staticCanopyMaterial: THREE.MeshStandardMaterial;
  pineCanopyMaterial: THREE.MeshStandardMaterial;
  oakCanopyMaterial: THREE.MeshStandardMaterial;
  redwoodCanopyMaterial: THREE.MeshStandardMaterial;
}

let cachedAssets: TreeAssetBundle | null = null;

export function getTreeAssets(): TreeAssetBundle {
  if (!cachedAssets) {
    const leafGeo = new THREE.OctahedronGeometry(0.45, 0);
    leafGeo.scale(1.2, 0.45, 0.8);

    const needleTex = createFoliageTextures('needle');
    const leafTex = createFoliageTextures('leaf');
    const pineBark = createTexturedBarkMaterial('pine');
    const oakBark = createTexturedBarkMaterial('oak');
    const redwoodBark = createTexturedBarkMaterial('redwood');

    cachedAssets = {
      pine: createPineGeometries(),
      oak: createOakGeometries(),
      redwood: createRedwoodGeometries(),
      logGeometry: createLogGeometry(),
      leafGeometry: prepPartNoUV(leafGeo),
      barkMaterial: pineBark,
      pineBarkMaterial: pineBark,
      oakBarkMaterial: oakBark,
      redwoodBarkMaterial: redwoodBark,
      stumpAndLogMaterial: createVertexColorWoodMaterial(),
      staticCanopyMaterial: createStaticFoliageMaterial(needleTex),
      pineCanopyMaterial: createWindFoliageMaterial(0.032, 1.8, needleTex),
      oakCanopyMaterial: createWindFoliageMaterial(0.036, 2.8, leafTex),
      redwoodCanopyMaterial: createWindFoliageMaterial(0.022, 9.5, needleTex),
    };
  }
  return cachedAssets;
}
