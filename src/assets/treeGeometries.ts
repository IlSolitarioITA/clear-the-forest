import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BARK_PBR, FOLIAGE_PBR } from '../config/constants';

export const windUniforms = {
  uTime: { value: 0 },
};

function prepPart(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo.clone();
  if (nonIndexed.getAttribute('uv')) {
    nonIndexed.deleteAttribute('uv');
  }
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

function addUniformVertexColor(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const clean = prepPart(geo);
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
  // Bark outer cylinder
  const bark = new THREE.CylinderGeometry(radiusTop, radiusBottom, height + 0.35, 8, 1, false);
  bark.translate(0, (height - 0.35) * 0.5, 0);

  // Fresh-cut inner wood top disc slightly raised
  const cutCap = new THREE.CylinderGeometry(radiusTop * 0.86, radiusTop * 0.86, 0.05, 8);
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
  // Horizontal log oriented along X axis (length 1.5m, radius 0.21m)
  const body = new THREE.CylinderGeometry(0.2, 0.22, 1.48, 8);
  body.rotateZ(Math.PI / 2);

  const capL = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 8);
  capL.rotateZ(Math.PI / 2);
  capL.translate(-0.74, 0, 0);

  const capR = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 8);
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
  const trunkPart = new THREE.CylinderGeometry(0.13, 0.34, 3.6, 7);
  trunkPart.translate(0, 1.5, 0);

  const c1 = new THREE.ConeGeometry(1.95, 3.3, 7);
  c1.translate(0, 3.55, 0);

  const c2 = new THREE.ConeGeometry(1.55, 3.0, 7);
  c2.rotateY(0.45);
  c2.translate(0, 5.25, 0);

  const c3 = new THREE.ConeGeometry(1.05, 2.5, 7);
  c3.rotateY(0.9);
  c3.translate(0, 6.85, 0);

  const canopy = mergeGeometries([prepPart(c1), prepPart(c2), prepPart(c3)], false);
  c1.dispose();
  c2.dispose();
  c3.dispose();

  return {
    trunk: prepPart(trunkPart),
    canopy,
    stump: createStumpGeometry(0.32, 0.44, 0.58),
  };
}

function createOakGeometries(): {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  stump: THREE.BufferGeometry;
} {
  const mainTrunk = new THREE.CylinderGeometry(0.24, 0.46, 4.1, 7);
  mainTrunk.translate(0, 1.75, 0);

  const branch1 = new THREE.CylinderGeometry(0.1, 0.19, 1.9, 6);
  branch1.rotateZ(0.55);
  branch1.rotateY(0.4);
  branch1.translate(0.55, 3.6, 0.25);

  const branch2 = new THREE.CylinderGeometry(0.09, 0.17, 1.7, 6);
  branch2.rotateZ(-0.5);
  branch2.rotateY(2.4);
  branch2.translate(-0.5, 3.45, -0.3);

  const trunk = mergeGeometries([prepPart(mainTrunk), prepPart(branch1), prepPart(branch2)], false);
  mainTrunk.dispose();
  branch1.dispose();
  branch2.dispose();

  const b1 = new THREE.IcosahedronGeometry(2.15, 1);
  b1.scale(1.12, 0.88, 1.05);
  b1.translate(0, 5.5, 0);

  const b2 = new THREE.IcosahedronGeometry(1.55, 1);
  b2.translate(1.25, 4.85, 0.65);

  const b3 = new THREE.IcosahedronGeometry(1.45, 1);
  b3.translate(-1.15, 4.95, -0.6);

  const b4 = new THREE.IcosahedronGeometry(1.3, 1);
  b4.translate(-0.35, 6.75, 0.55);

  const canopy = mergeGeometries([prepPart(b1), prepPart(b2), prepPart(b3), prepPart(b4)], false);
  b1.dispose();
  b2.dispose();
  b3.dispose();
  b4.dispose();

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
  const baseFlare = new THREE.CylinderGeometry(0.88, 1.38, 3.2, 8);
  baseFlare.translate(0, 1.0, 0);

  const upperTrunk = new THREE.CylinderGeometry(0.42, 0.88, 15.0, 8);
  upperTrunk.translate(0, 9.9, 0);

  const trunk = mergeGeometries([prepPart(baseFlare), prepPart(upperTrunk)], false);
  baseFlare.dispose();
  upperTrunk.dispose();

  const t1 = new THREE.ConeGeometry(4.1, 5.8, 8);
  t1.translate(0, 13.0, 0);

  const t2 = new THREE.ConeGeometry(3.45, 5.4, 8);
  t2.rotateY(0.38);
  t2.translate(0, 16.4, 0);

  const t3 = new THREE.ConeGeometry(2.65, 4.8, 8);
  t3.rotateY(0.76);
  t3.translate(0, 19.6, 0);

  const t4 = new THREE.ConeGeometry(1.75, 4.2, 8);
  t4.rotateY(1.15);
  t4.translate(0, 22.4, 0);

  const canopy = mergeGeometries([prepPart(t1), prepPart(t2), prepPart(t3), prepPart(t4)], false);
  t1.dispose();
  t2.dispose();
  t3.dispose();
  t4.dispose();

  return {
    trunk,
    canopy,
    stump: createStumpGeometry(1.05, 1.42, 0.95),
  };
}

function createWindFoliageMaterial(swayStrength: number, windStartY: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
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
  mat.customProgramCacheKey = () => `foliage-wind-${swayStrength}-${windStartY}`;

  return mat;
}

function createBarkMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: BARK_PBR.roughness,
    metalness: BARK_PBR.metalness,
    envMapIntensity: BARK_PBR.envMapIntensity,
    flatShading: true,
  });
}

function createStaticFoliageMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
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

    cachedAssets = {
      pine: createPineGeometries(),
      oak: createOakGeometries(),
      redwood: createRedwoodGeometries(),
      logGeometry: createLogGeometry(),
      leafGeometry: prepPart(leafGeo),
      barkMaterial: createBarkMaterial(),
      stumpAndLogMaterial: createVertexColorWoodMaterial(),
      staticCanopyMaterial: createStaticFoliageMaterial(),
      pineCanopyMaterial: createWindFoliageMaterial(0.032, 1.8),
      oakCanopyMaterial: createWindFoliageMaterial(0.036, 2.8),
      redwoodCanopyMaterial: createWindFoliageMaterial(0.022, 9.5),
    };
  }
  return cachedAssets;
}
