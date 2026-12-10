import { SPECIES_CONFIG, TreeSpecies } from './constants';

export type UpgradeKey = 'carry' | 'tool' | 'speed' | 'value' | 'harvester' | 'drone';

export const CARRY_CAPACITY_LEVELS = [4, 7, 11, 16, 22, 30, 40] as const;
export const CARRY_UPGRADE_COSTS = [45, 130, 320, 720, 1550, 3200] as const;
export const MAX_CARRY_LEVEL = CARRY_CAPACITY_LEVELS.length - 1;

export interface ToolTierSpec {
  tier: number;
  name: string;
  shortDesc: string;
  damage: number;
  cooldown: number;
  range: number;
  /** Wood hardness penetration: Pine=1.0, Oak=1.65, Redwood=2.8 */
  pierce: number;
  isChainsaw: boolean;
  /** Heat added per cut (0..1 scale; 0 for axes) */
  heatPerCut: number;
  /** Passive cooling rate per second */
  coolRate: number;
  cost: number;
}

export const TOOL_TIERS: readonly ToolTierSpec[] = [
  {
    tier: 1,
    name: 'Ascia da Boscaiolo',
    shortDesc: 'Colpi netti su Pini; fatica su legno duro di Querce e Sequoie',
    damage: 16,
    cooldown: 0.46,
    range: 4.5,
    pierce: 1.0,
    isChainsaw: false,
    heatPerCut: 0,
    coolRate: 1.0,
    cost: 0,
  },
  {
    tier: 2,
    name: 'Ascia Rinforzata',
    shortDesc: 'Testa pesante forgiata: miglior penetrazione su Pini e Querce',
    damage: 29,
    cooldown: 0.4,
    range: 4.9,
    pierce: 1.4,
    isChainsaw: false,
    heatPerCut: 0,
    coolRate: 1.0,
    cost: 90,
  },
  {
    tier: 3,
    name: 'Motosega Compatta',
    shortDesc: 'Taglio continuo rapido su Pini, ma si surriscalda se forzata su legno duro',
    damage: 16,
    cooldown: 0.21,
    range: 5.2,
    pierce: 1.55,
    isChainsaw: true,
    heatPerCut: 0.145,
    coolRate: 0.34,
    cost: 360,
  },
  {
    tier: 4,
    name: 'Motosega Forestale Pro',
    shortDesc: 'Alta coppia per Querce, raffreddamento potenziato e minor sforzo catena',
    damage: 29,
    cooldown: 0.16,
    range: 5.6,
    pierce: 2.25,
    isChainsaw: true,
    heatPerCut: 0.092,
    coolRate: 0.46,
    cost: 1150,
  },
  {
    tier: 5,
    name: 'Motosega Turbo Industriale',
    shortDesc: 'Bi-cilindrica con alette: abbatte Sequoie giganti con minima fatica termica',
    damage: 54,
    cooldown: 0.12,
    range: 6.2,
    pierce: 3.2,
    isChainsaw: true,
    heatPerCut: 0.055,
    coolRate: 0.65,
    cost: 3400,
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
  { level: 1, cargoCapacity: 40, cutDamage: 46, driveSpeed: 9.5, cost: 2800 },
  { level: 2, cargoCapacity: 60, cutDamage: 88, driveSpeed: 11.5, cost: 6800 },
  { level: 3, cargoCapacity: 80, cutDamage: 155, driveSpeed: 13.5, cost: 14500 },
] as const;
export const MAX_HARVESTER_LEVEL = HARVESTER_SPECS.length;

export const DRONE_COSTS = [650, 1400, 2800, 5200, 9200, 16000] as const;
export const MAX_DRONES = DRONE_COSTS.length;

export const SPEED_UPGRADE_COSTS = [55, 145, 340, 760, 1600, 3200] as const;
export const MAX_SPEED_LEVEL = SPEED_UPGRADE_COSTS.length;
export const SPEED_BONUS_PER_LEVEL = 0.1;

export const VALUE_UPGRADE_COSTS = [70, 190, 460, 1050, 2200, 4400] as const;
export const MAX_VALUE_LEVEL = VALUE_UPGRADE_COSTS.length;
export const VALUE_BONUS_PER_LEVEL = 0.15;

export function getToolSpec(tier: number): ToolTierSpec {
  const idx = Math.max(0, Math.min(TOOL_TIERS.length - 1, tier - 1));
  return TOOL_TIERS[idx];
}

export function computeEffectiveCutDamage(
  tool: ToolTierSpec,
  species: TreeSpecies,
  currentHeat: number
): { damage: number; resistanceRatio: number } {
  const hardness = SPECIES_CONFIG[species].hardness;
  const penetration = Math.min(1, tool.pierce / hardness);
  // Above 72% heat, chainsaw loses cutting push (strain penalty up to -35%)
  const heatFactor =
    tool.isChainsaw && currentHeat > 0.72
      ? Math.max(0.65, 1 - ((currentHeat - 0.72) / 0.28) * 0.35)
      : 1.0;
  const dmg = Math.max(2, Math.round(tool.damage * penetration * heatFactor));
  return { damage: dmg, resistanceRatio: hardness / tool.pierce };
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
