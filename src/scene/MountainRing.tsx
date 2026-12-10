import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CABIN_X, CABIN_Y, CABIN_Z } from '../config/constants';
import { getTerrainHeight } from '../engine/terrainMath';

const INNER_RADIUS = 258;
const OUTER_RADIUS = 620;
const ANGLE_SEGS = 128;
const RADIAL_SEGS = 28;

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic alpine mountain height around the 500x500m valley,
 * seamlessly blending from the valley rim up to snow-dusted peaks and
 * forming a flat panoramic summit plateau around (CABIN_X, CABIN_Y, CABIN_Z).
 */
function sampleMountainRingHeight(x: number, z: number): number {
  // Distance outside the square 500x500m valley boundary
  const dxBox = Math.max(0, Math.abs(x) - 248);
  const dzBox = Math.max(0, Math.abs(z) - 248);
  const outsideDist = Math.hypot(dxBox, dzBox);

  const rimBase = getTerrainHeight(
    Math.max(-248, Math.min(248, x)),
    Math.max(-248, Math.min(248, z))
  );

  // Smooth rise from valley edge to towering alpine peaks, tapering softly at far horizon
  const rise = smoothstep(0, 125, outsideDist);
  const farTaper = 1 - smoothstep(230, 380, outsideDist) * 0.45;
  const ang = Math.atan2(z, x);

  const ridge1 = Math.abs(Math.sin(ang * 5.0 + 0.6)) * 58;
  const ridge2 = Math.abs(Math.cos(ang * 9.0 - 1.2 + outsideDist * 0.012)) * 34;
  const crag =
    Math.sin(x * 0.019 + z * 0.013) * 18 +
    Math.cos(x * 0.041 - z * 0.036) * 8.5 +
    Math.sin(x * 0.085 + z * 0.072) * 3.2;

  let h = rimBase + rise * farTaper * (54 + ridge1 + ridge2 + crag);

  // Sculpt dominant North Summit Plateau for the Final Mountain Cabin at (CABIN_X, CABIN_Y, CABIN_Z)
  const dCabin = Math.hypot(x - CABIN_X, z - CABIN_Z);
  if (dCabin < 88) {
    const plateauBlend = 1 - smoothstep(18, 86, dCabin);
    // Slightly lower on the immediate south cliff edge (z > CABIN_Z + 9.5) for dramatic drop-off view!
    const southDrop = z > CABIN_Z + 10.5 ? smoothstep(CABIN_Z + 10.5, CABIN_Z + 38, z) * 26 : 0;
    const targetSummitH = CABIN_Y - southDrop;
    h = h * (1 - plateauBlend) + targetSummitH * plateauBlend;
  }

  return h;
}

function buildMountainRingGeometry(): THREE.BufferGeometry {
  const ringVerts = ANGLE_SEGS + 1;
  const totalVerts = (RADIAL_SEGS + 1) * ringVerts;
  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  const indices: number[] = [];

  const cForestSlope = new THREE.Color('#3b4e2f');
  const cAlpineRock = new THREE.Color('#5a6066');
  const cHighSlate = new THREE.Color('#70777e');
  const cSnowPeak = new THREE.Color('#dce5ee');
  const tmp = new THREE.Color();

  for (let rIdx = 0; rIdx <= RADIAL_SEGS; rIdx++) {
    const rt = rIdx / RADIAL_SEGS;
    // Denser rings near the inner valley rim & cabin summit, wider toward outer horizon
    const curvedT = Math.pow(rt, 1.35);
    const radius = INNER_RADIUS + curvedT * (OUTER_RADIUS - INNER_RADIUS);

    for (let aIdx = 0; aIdx <= ANGLE_SEGS; aIdx++) {
      const ang = (aIdx / ANGLE_SEGS) * Math.PI * 2;
      // Superellipse-blended coordinates so inner ring hugs the 500x500m valley perimeter cleanly
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const maxAxis = Math.max(Math.abs(cosA), Math.abs(sinA), 0.0001);
      const squareBlend = 1 - smoothstep(0.0, 0.35, rt);
      const sqFactor = 1 / maxAxis;
      const effR = radius * (1 - squareBlend + squareBlend * sqFactor * 0.96);

      const x = cosA * effR;
      const z = sinA * effR;
      const y = rIdx === 0 ? sampleMountainRingHeight(x, z) - 4.0 : sampleMountainRingHeight(x, z);

      const vIdx = rIdx * ringVerts + aIdx;
      positions[vIdx * 3] = x;
      positions[vIdx * 3 + 1] = y;
      positions[vIdx * 3 + 2] = z;

      // Natural elevation-based alpine biome coloring (forest foothills -> slate rock -> snow peaks)
      const snowNoise = Math.sin(x * 0.045) * Math.cos(z * 0.045) * 9.0;
      const dCabin = Math.hypot(x - CABIN_X, z - CABIN_Z);

      if (dCabin < 24) {
        // Rocky alpine summit pad beneath the log cabin
        tmp.copy(cAlpineRock).lerp(cHighSlate, 0.45);
      } else if (y < 34) {
        const t = smoothstep(6, 34, y);
        tmp.copy(cForestSlope).lerp(cAlpineRock, t);
      } else if (y + snowNoise < 88) {
        const t = smoothstep(34, 88, y + snowNoise);
        tmp.copy(cAlpineRock).lerp(cHighSlate, t);
      } else {
        const t = smoothstep(86, 118, y + snowNoise);
        tmp.copy(cHighSlate).lerp(cSnowPeak, t);
      }

      const shade = (Math.sin(x * 0.07) * Math.cos(z * 0.06)) * 0.035;
      colors[vIdx * 3] = Math.max(0, Math.min(1, tmp.r + shade));
      colors[vIdx * 3 + 1] = Math.max(0, Math.min(1, tmp.g + shade));
      colors[vIdx * 3 + 2] = Math.max(0, Math.min(1, tmp.b + shade));
    }
  }

  for (let rIdx = 0; rIdx < RADIAL_SEGS; rIdx++) {
    for (let aIdx = 0; aIdx < ANGLE_SEGS; aIdx++) {
      const a = rIdx * ringVerts + aIdx;
      const b = a + 1;
      const c = (rIdx + 1) * ringVerts + aIdx;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function MountainRing() {
  const geo = useMemo(() => buildMountainRingGeometry(), []);

  useEffect(() => {
    return () => geo.dispose();
  }, [geo]);

  return (
    <mesh geometry={geo} receiveShadow name="alpine-mountain-ring">
      <meshStandardMaterial
        vertexColors
        roughness={0.95}
        metalness={0.0}
        envMapIntensity={0.2}
        flatShading
      />
    </mesh>
  );
}
