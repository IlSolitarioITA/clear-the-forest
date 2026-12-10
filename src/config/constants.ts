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

// Tighter ±48m frustum following the player for crisp high-texel-density shadows
export const SHADOW_FRUSTUM_HALF = 48;

export const INITIAL_SHOULDER_CAPACITY = 4;
export const CHOP_RANGE = 4.6;
export const CHOP_COOLDOWN = 0.42;
export const AXE_DAMAGE = 18;

// Sawmill drop-off zone (matches SawmillBase Piazzola di Scarico Legna)
export const DROPOFF_CENTER_X = 5.2;
export const DROPOFF_CENTER_Z = 4.8;
export const DROPOFF_HALF_W = 4.1;
export const DROPOFF_HALF_D = 3.2;
// Outer loading end of the sawmill roller conveyor -> slides along -X through saw into collection bin
export const SAWMILL_CONVEYOR_START: readonly [number, number, number] = [3.55, 1.38, -2.65];
export const SAWMILL_CONVEYOR_END: readonly [number, number, number] = [-1.85, 1.38, -2.65];
export const SAWMILL_INTAKE_POS = SAWMILL_CONVEYOR_START;

// Fuel Station Pad in clearing (west of Sawmill, near Harvester spawn)
export const FUEL_STATION_X = -13.2;
export const FUEL_STATION_Z = -1.2;
export const FUEL_ZONE_HALF_W = 4.2;
export const FUEL_ZONE_HALF_D = 3.8;
export const HARVESTER_MAX_FUEL = 100;
export const MAX_JERRYCANS = 5;
export const JERRYCAN_FUEL_AMOUNT = 35; // +35L per portable jerrycan
export const JERRYCAN_COST = 85; // ~$2.43/L (>2x pump price for field autonomy)
export const PUMP_COST_PER_LITER = 1.15; // $115 for full 100L harvester tank at station

// Panoramic Summit Mountain Cabin (North peak overlooking the 500x500m valley & Sawmill)
export const CABIN_X = 0;
export const CABIN_Y = 96;
export const CABIN_Z = -305;
export const CABIN_FLOOR_Y = CABIN_Y + 0.42;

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

export const enum TreeState {
  Alive = 0,
  Falling = 1,
  Stump = 2,
  Cleared = 3,
}

export type GameMode = 'classic' | 'total' | 'creative';

export const SPECIES_CONFIG = [
  {
    id: TreeSpecies.Pine,
    key: 'pine',
    label: 'Pino',
    logKey: 'wood',
    count: PINE_COUNT,
    minRadius: CLEARING_RADIUS + 2.5,
    maxRadius: 118,
    minSpacing: 3.1,
    baseHp: 40,
    hardness: 1.0,
    woodValue: 4,
    logWeight: 1,
    minLogs: 2,
    maxLogs: 3,
    minScale: 0.85,
    maxScale: 1.35,
    trunkRadius: 0.34,
  },
  {
    id: TreeSpecies.Oak,
    key: 'oak',
    label: 'Quercia',
    logKey: 'oak_log',
    count: OAK_COUNT,
    minRadius: 115,
    maxRadius: 185,
    minSpacing: 4.1,
    baseHp: 95,
    hardness: 1.65,
    woodValue: 14,
    logWeight: 2,
    minLogs: 3,
    maxLogs: 3,
    minScale: 0.9,
    maxScale: 1.4,
    trunkRadius: 0.46,
  },
  {
    id: TreeSpecies.Redwood,
    key: 'redwood',
    label: 'Sequoia Gigante',
    logKey: 'redwood_log',
    count: REDWOOD_COUNT,
    minRadius: 180,
    maxRadius: HALF_WORLD - 6,
    minSpacing: 5.4,
    baseHp: 240,
    hardness: 2.8,
    woodValue: 46,
    logWeight: 4,
    minLogs: 4,
    maxLogs: 4,
    minScale: 0.95,
    maxScale: 1.5,
    trunkRadius: 1.05,
  },
] as const;

export type ShadowQuality = 'off' | 'medium' | 'high' | 'ultra';
export type CameraMode = 'third' | 'first';

export const SHADOW_MAP_SIZES: Record<ShadowQuality, number> = {
  off: 0,
  medium: 1024,
  high: 2048,
  ultra: 4096,
};
