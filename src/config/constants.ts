export const WORLD_SIZE = 500;
export const HALF_WORLD = WORLD_SIZE / 2;
export const CLEARING_RADIUS = 20;

export const TOTAL_TREES = 10_000;
export const PINE_COUNT = 4_500;
export const OAK_COUNT = 3_500;
export const REDWOOD_COUNT = 2_000;

export const CHUNK_GRID_SIZE = 5; // 5x5 = 25 chunks (100m x 100m each)
export const CHUNK_SIZE = WORLD_SIZE / CHUNK_GRID_SIZE;
export const TOTAL_CHUNKS = CHUNK_GRID_SIZE * CHUNK_GRID_SIZE;

export const SPATIAL_CELL_SIZE = 10; // 10m x 10m spatial hash cells

export const SHADOW_FRUSTUM_HALF = 65; // ±65m shadow frustum following camera target

export const FOLIAGE_PBR = {
  roughness: 0.92,
  metalness: 0.0,
  envMapIntensity: 0.25,
} as const;

export const BARK_PBR = {
  roughness: 0.94,
  metalness: 0.0,
  envMapIntensity: 0.2,
} as const;

export const enum TreeSpecies {
  Pine = 0,
  Oak = 1,
  Redwood = 2,
}

export const SPECIES_CONFIG = [
  {
    id: TreeSpecies.Pine,
    key: 'pine',
    label: 'Pino',
    count: PINE_COUNT,
    minRadius: CLEARING_RADIUS + 2.5,
    maxRadius: 118,
    minSpacing: 3.1,
    baseHp: 30,
    woodValue: 5,
    minScale: 0.85,
    maxScale: 1.35,
  },
  {
    id: TreeSpecies.Oak,
    key: 'oak',
    label: 'Quercia',
    count: OAK_COUNT,
    minRadius: 115,
    maxRadius: 185,
    minSpacing: 4.1,
    baseHp: 65,
    woodValue: 14,
    minScale: 0.9,
    maxScale: 1.4,
  },
  {
    id: TreeSpecies.Redwood,
    key: 'redwood',
    label: 'Sequoia Gigante',
    count: REDWOOD_COUNT,
    minRadius: 180,
    maxRadius: HALF_WORLD - 6,
    minSpacing: 5.4,
    baseHp: 160,
    woodValue: 40,
    minScale: 0.95,
    maxScale: 1.5,
  },
] as const;

export type ShadowQuality = 'off' | 'medium' | 'high' | 'ultra';

export const SHADOW_MAP_SIZES: Record<ShadowQuality, number> = {
  off: 0,
  medium: 1024,
  high: 2048,
  ultra: 4096,
};
