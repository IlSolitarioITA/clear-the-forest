import {
  CHUNK_GRID_SIZE,
  CHUNK_SIZE,
  HALF_WORLD,
  OAK_COUNT,
  PINE_COUNT,
  REDWOOD_COUNT,
  SPATIAL_CELL_SIZE,
  SPECIES_CONFIG,
  TOTAL_CHUNKS,
  TOTAL_TREES,
  TreeSpecies,
  WORLD_SIZE,
} from '../config/constants';
import { getTerrainHeight } from './terrainMath';

export interface ChunkSpeciesBuckets {
  chunkId: number;
  cx: number;
  cz: number;
  pine: Int32Array;
  oak: Int32Array;
  redwood: Int32Array;
}

export interface ForestData {
  count: number;
  posX: Float32Array;
  posY: Float32Array;
  posZ: Float32Array;
  scale: Float32Array;
  rotY: Float32Array;
  tiltX: Float32Array;
  tiltZ: Float32Array;
  colorTint: Float32Array;
  hp: Float32Array;
  maxHp: Float32Array;
  species: Uint8Array;
  alive: Uint8Array;
  chunkId: Uint8Array;
  // Spatial Hash Grid (flat linked-list, zero GC)
  gridDim: number;
  cellHead: Int32Array;
  nextInCell: Int32Array;
  // Pre-partitioned 5x5 GPU chunk buckets
  chunks: ChunkSpeciesBuckets[];
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getChunkCoords(x: number, z: number): { cx: number; cz: number; chunkId: number } {
  const cx = Math.max(0, Math.min(CHUNK_GRID_SIZE - 1, Math.floor((x + HALF_WORLD) / CHUNK_SIZE)));
  const cz = Math.max(0, Math.min(CHUNK_GRID_SIZE - 1, Math.floor((z + HALF_WORLD) / CHUNK_SIZE)));
  return { cx, cz, chunkId: cz * CHUNK_GRID_SIZE + cx };
}

function getGridCell(x: number, z: number, gridDim: number): { gx: number; gz: number; cell: number } {
  const gx = Math.max(0, Math.min(gridDim - 1, Math.floor((x + HALF_WORLD) / SPATIAL_CELL_SIZE)));
  const gz = Math.max(0, Math.min(gridDim - 1, Math.floor((z + HALF_WORLD) / SPATIAL_CELL_SIZE)));
  return { gx, gz, cell: gz * gridDim + gx };
}

function generateForestData(seed = 20260401): ForestData {
  const rand = createMulberry32(seed);
  const count = TOTAL_TREES;

  const posX = new Float32Array(count);
  const posY = new Float32Array(count);
  const posZ = new Float32Array(count);
  const scale = new Float32Array(count);
  const rotY = new Float32Array(count);
  const tiltX = new Float32Array(count);
  const tiltZ = new Float32Array(count);
  const colorTint = new Float32Array(count);
  const hp = new Float32Array(count);
  const maxHp = new Float32Array(count);
  const species = new Uint8Array(count);
  const alive = new Uint8Array(count);
  const chunkId = new Uint8Array(count);

  const gridDim = Math.ceil(WORLD_SIZE / SPATIAL_CELL_SIZE);
  const cellHead = new Int32Array(gridDim * gridDim);
  cellHead.fill(-1);
  const nextInCell = new Int32Array(count);
  nextInCell.fill(-1);

  const margin = 5.5;
  const maxCoord = HALF_WORLD - margin;

  const isTooClose = (x: number, z: number, minDistSq: number): boolean => {
    const { gx, gz } = getGridCell(x, z, gridDim);
    for (let dz = -1; dz <= 1; dz++) {
      const nz = gz + dz;
      if (nz < 0 || nz >= gridDim) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = gx + dx;
        if (nx < 0 || nx >= gridDim) continue;
        let idx = cellHead[nz * gridDim + nx];
        while (idx !== -1) {
          const ddx = posX[idx] - x;
          const ddz = posZ[idx] - z;
          if (ddx * ddx + ddz * ddz < minDistSq) {
            return true;
          }
          idx = nextInCell[idx];
        }
      }
    }
    return false;
  };

  let cursor = 0;

  // Ring definitions with slight organic overlap between rings
  const ringSpecs = [
    {
      speciesId: TreeSpecies.Pine,
      target: PINE_COUNT,
      rMin: 22.5,
      rMax: 122.0,
      minSpacing: 2.45,
      useSquareOuter: false,
      cfg: SPECIES_CONFIG[TreeSpecies.Pine],
    },
    {
      speciesId: TreeSpecies.Oak,
      target: OAK_COUNT,
      rMin: 112.0,
      rMax: 186.0,
      minSpacing: 3.35,
      useSquareOuter: false,
      cfg: SPECIES_CONFIG[TreeSpecies.Oak],
    },
    {
      speciesId: TreeSpecies.Redwood,
      target: REDWOOD_COUNT,
      rMin: 178.0,
      rMax: HALF_WORLD * 1.42, // fills corners of the 500x500m square
      minSpacing: 5.2,
      useSquareOuter: true,
      cfg: SPECIES_CONFIG[TreeSpecies.Redwood],
    },
  ] as const;

  for (const ring of ringSpecs) {
    let placed = 0;
    let spacing = ring.minSpacing;
    let attempts = 0;
    const rMinSq = ring.rMin * ring.rMin;
    const rMaxSq = ring.rMax * ring.rMax;

    while (placed < ring.target) {
      attempts++;
      if (attempts > ring.target * 24) {
        // Gently relax spacing if dense pocket occurs so we always hit exact 10,000 trees
        spacing *= 0.92;
        attempts = 0;
      }

      let x: number;
      let z: number;

      if (ring.useSquareOuter) {
        // Uniform sample inside 500x500m square outside rMin
        x = (rand() * 2 - 1) * maxCoord;
        z = (rand() * 2 - 1) * maxCoord;
        const rSq = x * x + z * z;
        if (rSq < rMinSq) continue;
      } else {
        // Area-uniform annular sampling with slight jitter
        const u = rand();
        const r = Math.sqrt(rMinSq + u * (rMaxSq - rMinSq));
        const theta = rand() * Math.PI * 2;
        x = Math.cos(theta) * r;
        z = Math.sin(theta) * r;
        if (Math.abs(x) > maxCoord || Math.abs(z) > maxCoord) continue;
      }

      if (isTooClose(x, z, spacing * spacing)) continue;

      const idx = cursor++;
      const y = getTerrainHeight(x, z);
      const s = ring.cfg.minScale + rand() * (ring.cfg.maxScale - ring.cfg.minScale);

      posX[idx] = x;
      posY[idx] = y;
      posZ[idx] = z;
      scale[idx] = s;
      rotY[idx] = rand() * Math.PI * 2;
      tiltX[idx] = (rand() - 0.5) * 0.06;
      tiltZ[idx] = (rand() - 0.5) * 0.06;
      colorTint[idx] = rand();
      hp[idx] = ring.cfg.baseHp * s;
      maxHp[idx] = ring.cfg.baseHp * s;
      species[idx] = ring.speciesId;
      alive[idx] = 1;

      const { chunkId: cid } = getChunkCoords(x, z);
      chunkId[idx] = cid;

      // Insert into Spatial Hash Grid
      const { cell } = getGridCell(x, z, gridDim);
      nextInCell[idx] = cellHead[cell];
      cellHead[cell] = idx;

      placed++;
    }
  }

  // Build 5x5 chunk buckets per species (compact Int32Arrays)
  const tempBuckets: number[][][] = Array.from({ length: TOTAL_CHUNKS }, () => [[], [], []]);
  for (let i = 0; i < count; i++) {
    tempBuckets[chunkId[i]][species[i]].push(i);
  }

  const chunks: ChunkSpeciesBuckets[] = new Array(TOTAL_CHUNKS);
  for (let cid = 0; cid < TOTAL_CHUNKS; cid++) {
    const cx = cid % CHUNK_GRID_SIZE;
    const cz = Math.floor(cid / CHUNK_GRID_SIZE);
    chunks[cid] = {
      chunkId: cid,
      cx,
      cz,
      pine: Int32Array.from(tempBuckets[cid][TreeSpecies.Pine]),
      oak: Int32Array.from(tempBuckets[cid][TreeSpecies.Oak]),
      redwood: Int32Array.from(tempBuckets[cid][TreeSpecies.Redwood]),
    };
  }

  return {
    count,
    posX,
    posY,
    posZ,
    scale,
    rotY,
    tiltX,
    tiltZ,
    colorTint,
    hp,
    maxHp,
    species,
    alive,
    chunkId,
    gridDim,
    cellHead,
    nextInCell,
    chunks,
  };
}

let cachedForest: ForestData | null = null;

export function getForestData(): ForestData {
  if (!cachedForest) {
    cachedForest = generateForestData();
  }
  return cachedForest;
}

/**
 * O(1) spatial query for all living trees within `radius` meters of (x, z).
 * Writes matching tree indices into `out` and returns the count found.
 */
export function queryTreesInRadius(
  forest: ForestData,
  x: number,
  z: number,
  radius: number,
  out: number[]
): number {
  out.length = 0;
  const rSq = radius * radius;
  const cellSpan = Math.ceil(radius / SPATIAL_CELL_SIZE);
  const { gx, gz } = getGridCell(x, z, forest.gridDim);

  for (let dz = -cellSpan; dz <= cellSpan; dz++) {
    const nz = gz + dz;
    if (nz < 0 || nz >= forest.gridDim) continue;
    for (let dx = -cellSpan; dx <= cellSpan; dx++) {
      const nx = gx + dx;
      if (nx < 0 || nx >= forest.gridDim) continue;
      let idx = forest.cellHead[nz * forest.gridDim + nx];
      while (idx !== -1) {
        if (forest.alive[idx] === 1) {
          const ddx = forest.posX[idx] - x;
          const ddz = forest.posZ[idx] - z;
          if (ddx * ddx + ddz * ddz <= rSq) {
            out.push(idx);
          }
        }
        idx = forest.nextInCell[idx];
      }
    }
  }
  return out.length;
}
