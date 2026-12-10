import { SPECIES_CONFIG, TreeSpecies } from './constants';

export type UpgradeKey = 'carry' | 'tool' | 'speed' | 'value' | 'harvester' | 'drone';

export const CARRY_CAPACITY_LEVELS = [4, 7, 11, 16, 22, 30, 40] as const;
export const CARRY_UPGRADE_COSTS = [35, 95, 220, 480, 950, 1850] as const;
export const MAX_CARRY_LEVEL = CARRY_CAPACITY_LEVELS.length - 1;

export interface ToolTierSpec {
  tier: number;
  name: string;
  shortDesc: string;
  damage: number;
  cooldown: number;
  range: number;
  isChainsaw: boolean;
  cost: number;
}

export const TOOL_TIERS: readonly ToolTierSpec[] = [
  {
    tier: 1,
    name: 'Ascia da Boscaiolo',
    shortDesc: 'Taglio base bilanciato',
    damage: 18,
    cooldown: 0.42,
    range: 4.6,
    isChainsaw: false,
    cost: 0,
  },
  {
    tier: 2,
    name: 'Ascia Rinforzata',
    shortDesc: 'Testa pesante forgiata con ghiera in ottone, +78% danno',
    damage: 32,
    cooldown: 0.36,
    range: 5.0,
    isChainsaw: false,
    cost: 65,
  },
  {
    tier: 3,
    name: 'Motosega Compatta',
    shortDesc: 'Corpo compatto arancione, marmitta laterale e taglio continuo rapido',
    damage: 24,
    cooldown: 0.16,
    range: 5.3,
    isChainsaw: true,
    cost: 210,
  },
  {
    tier: 4,
    name: 'Motosega Forestale Pro',
    shortDesc: 'Griglia motore Pro, ramponi metallici e barra lunga per querce e sequoie',
    damage: 45,
    cooldown: 0.13,
    range: 5.7,
    isChainsaw: true,
    cost: 580,
  },
  {
    tier: 5,
    name: 'Motosega Turbo Industriale',
    shortDesc: 'Bi-cilindrica con alette, doppio scarico cromato e doppia barra rinforzata',
    damage: 88,
    cooldown: 0.1,
    range: 6.3,
    isChainsaw: true,
    cost: 1500,
  },
] as const;

export const MAX_TOOL_TIER = TOOL_TIERS.length;

export interface HarvesterLevelSpec {
  level: number;
  cargoCapacity: number;
  cutDamage: number;
  driveSpeed: number;
  cost: number;
}

export const HARVESTER_SPECS: readonly HarvesterLevelSpec[] = [
  { level: 1, cargoCapacity: 40, cutDamage: 48, driveSpeed: 9.5, cost: 1200 },
  { level: 2, cargoCapacity: 60, cutDamage: 88, driveSpeed: 11.5, cost: 2800 },
  { level: 3, cargoCapacity: 80, cutDamage: 150, driveSpeed: 13.5, cost: 5500 },
] as const;
export const MAX_HARVESTER_LEVEL = HARVESTER_SPECS.length;

export const DRONE_COSTS = [320, 650, 1200, 2100, 3600, 6000] as const;
export const MAX_DRONES = DRONE_COSTS.length; // up to 6 autonomous cutting drones

export const SPEED_UPGRADE_COSTS = [40, 100, 210, 420, 780, 1400] as const;
export const MAX_SPEED_LEVEL = SPEED_UPGRADE_COSTS.length;
export const SPEED_BONUS_PER_LEVEL = 0.1;

export const VALUE_UPGRADE_COSTS = [50, 125, 260, 520, 980, 1800] as const;
export const MAX_VALUE_LEVEL = VALUE_UPGRADE_COSTS.length;
export const VALUE_BONUS_PER_LEVEL = 0.15;

export function getToolSpec(tier: number): ToolTierSpec {
  const idx = Math.max(0, Math.min(TOOL_TIERS.length - 1, tier - 1));
  return TOOL_TIERS[idx];
}

export function getHarvesterSpec(level: number): HarvesterLevelSpec {
  const idx = Math.max(0, Math.min(HARVESTER_SPECS.length - 1, level - 1));
  return HARVESTER_SPECS[idx];
}

export function getSpeedMultiplier(speedLevel: number): number {
  return 1 + speedLevel * SPEED_BONUS_PER_LEVEL;
}

export function getWoodValueMultiplier(valueLevel: number): number {
  return 1 + valueLevel * VALUE_BONUS_PER_LEVEL;
}

export function getEffectiveWoodValue(species: TreeSpecies, valueLevel: number): number {
  return Math.round(SPECIES_CONFIG[species].woodValue * getWoodValueMultiplier(valueLevel));
}

export function getNextUpgradeCost(
  key: UpgradeKey,
  levels: {
    carryLevel: number;
    toolTier: number;
    speedLevel: number;
    valueLevel: number;
    harvesterLevel: number;
    droneCount: number;
  }
): number | null {
  switch (key) {
    case 'carry':
      return levels.carryLevel < MAX_CARRY_LEVEL ? CARRY_UPGRADE_COSTS[levels.carryLevel] : null;
    case 'tool':
      return levels.toolTier < MAX_TOOL_TIER ? TOOL_TIERS[levels.toolTier].cost : null;
    case 'speed':
      return levels.speedLevel < MAX_SPEED_LEVEL ? SPEED_UPGRADE_COSTS[levels.speedLevel] : null;
    case 'value':
      return levels.valueLevel < MAX_VALUE_LEVEL ? VALUE_UPGRADE_COSTS[levels.valueLevel] : null;
    case 'harvester':
      return levels.harvesterLevel < MAX_HARVESTER_LEVEL
        ? HARVESTER_SPECS[levels.harvesterLevel].cost
        : null;
    case 'drone':
      return levels.droneCount < MAX_DRONES ? DRONE_COSTS[levels.droneCount] : null;
  }
}
