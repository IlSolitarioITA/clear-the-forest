import { useMemo } from 'react';
import * as THREE from 'three';
import { CLEARING_RADIUS, HALF_WORLD, WORLD_SIZE } from '../config/constants';
import { getTerrainHeight } from '../engine/terrainMath';

const TERRAIN_SEGMENTS = 180;
const SKIRT_SEGMENTS = 80;
const SKIRT_DEPTH = 34;

function buildTerrainGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cClearing = new THREE.Color('#9c8669');
  const cClearingEdge = new THREE.Color('#77764b');
  const cPineFloor = new THREE.Color('#4c6336');
  const cOakFloor = new THREE.Color('#456131');
  const cRedwoodFloor = new THREE.Color('#344927');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z);
    pos.setY(i, y);

    const r = Math.hypot(x, z);
    const noise = Math.sin(x * 0.11) * Math.cos(z * 0.13) * 0.04;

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

    // Slight organic darkening in low dips and lightening on ridges
    const heightShade = Math.max(-0.06, Math.min(0.06, y * 0.006)) + noise;
    colors[i * 3] = Math.max(0, Math.min(1, tmp.r + heightShade));
    colors[i * 3 + 1] = Math.max(0, Math.min(1, tmp.g + heightShade));
    colors[i * 3 + 2] = Math.max(0, Math.min(1, tmp.b + heightShade * 0.8));
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildRockySkirtGeometry(): THREE.BufferGeometry {
  // 4 cliff walls around the perimeter of the 500x500m map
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

      // Subtle deterministic rocky crag flare at the bottom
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

  // North (-Z), East (+X), South (+Z), West (-X)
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

  return (
    <group name="terrain-root">
      <mesh geometry={terrainGeo} receiveShadow>
        <meshStandardMaterial
          vertexColors
          roughness={0.96}
          metalness={0.0}
          envMapIntensity={0.22}
        />
      </mesh>
      <mesh geometry={skirtGeo} receiveShadow>
        <meshStandardMaterial
          color="#595d61"
          roughness={0.95}
          metalness={0.0}
          envMapIntensity={0.18}
          flatShading
        />
      </mesh>
    </group>
  );
}
