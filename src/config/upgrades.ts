import { SPECIES_CONFIG, TreeSpecies } from './constants';

export type UpgradeKey =
  | 'carry'
  | 'tool'
  | 'speed'
  | 'value'
  | 'harvester'
  | 'truck'
  | 'drone'
  | 'collectorDrone'
  | 'sawmillStyle'
  | 'fuelStationStyle';

export const CARRY_CAPACITY_LEVELS = [4, 7, 11, 16, 22, 30, 40] as const;
export const CARRY_UPGRADE_COSTS = [75, 220, 580, 1450, 3400, 7800] as const;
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
  /** Arm stamina drained per axe swing (0..1; 0 for chainsaws) */
  staminaPerSwing: number;
  /** Arm stamina recovery per second */
  staminaRecovery: number;
  /** Heat added per chainsaw cut (0..1; 0 for axes) */
  heatPerCut: number;
  /** Passive cooling rate per second */
  coolRate: number;
  cost: number;
}

export const TOOL_TIERS: readonly ToolTierSpec[] = [
  {
    tier: 1,
    name: 'Ascia da Boscaiolo',
    shortDesc: 'Swing completo con fatica braccia; fatica molto su Querce e Sequoie',
    damage: 14,
    cooldown: 0.72,
    range: 4.5,
    pierce: 0.9,
    isChainsaw: false,
    staminaPerSwing: 0.24,
    staminaRecovery: 0.3,
    heatPerCut: 0,
    coolRate: 1.0,
    cost: 0,
  },
  {
    tier: 2,
    name: 'Ascia Rinforzata',
    shortDesc: 'Colpi più pesanti e meno fatica; penetrazione migliorata su Pini e Querce',
    damage: 25,
    cooldown: 0.62,
    range: 4.9,
    pierce: 1.32,
    isChainsaw: false,
    staminaPerSwing: 0.19,
    staminaRecovery: 0.34,
    heatPerCut: 0,
    coolRate: 1.0,
    cost: 160,
  },
  {
    tier: 3,
    name: 'Motosega Compatta',
    shortDesc: 'Vero salto di qualità: taglio continuo netto (~3× più rapido dell’ascia)',
    damage: 20,
    cooldown: 0.19,
    range: 5.2,
    pierce: 1.75,
    isChainsaw: true,
    staminaPerSwing: 0,
    staminaRecovery: 1.0,
    heatPerCut: 0.11,
    coolRate: 0.38,
    cost: 820,
  },
  {
    tier: 4,
    name: 'Motosega Forestale Pro',
    shortDesc: 'Abbatte Querce in pochi istanti con ottimo raffreddamento e ramponi Pro',
    damage: 36,
    cooldown: 0.14,
    range: 5.7,
    pierce: 2.5,
    isChainsaw: true,
    staminaPerSwing: 0,
    staminaRecovery: 1.0,
    heatPerCut: 0.075,
    coolRate: 0.5,
    cost: 3200,
  },
  {
    tier: 5,
    name: 'Motosega Turbo Industriale',
    shortDesc: 'Bi-cilindrica con doppia barra: divora Sequoie giganti con calore minimo',
    damage: 68,
    cooldown: 0.11,
    range: 6.3,
    pierce: 3.4,
    isChainsaw: true,
    staminaPerSwing: 0,
    staminaRecovery: 1.0,
    heatPerCut: 0.048,
    coolRate: 0.7,
    cost: 11500,
  },
] as const;

export const MAX_TOOL_TIER = TOOL_TIERS.length;

export interface HarvesterLevelSpec {
  level: number;
  cargoCapacity: number;
  cutDamage: number;
  driveSpeed: number;
  fuelEfficiency: number; // multiplier < 1 means less fuel used
  cost: number;
}

export const HARVESTER_SPECS: readonly HarvesterLevelSpec[] = [
  { level: 1, cargoCapacity: 45, cutDamage: 65, driveSpeed: 10.2, fuelEfficiency: 1.0, cost: 14500 },
  { level: 2, cargoCapacity: 65, cutDamage: 120, driveSpeed: 12.2, fuelEfficiency: 0.82, cost: 38000 },
  { level: 3, cargoCapacity: 90, cutDamage: 210, driveSpeed: 14.4, fuelEfficiency: 0.65, cost: 92000 },
] as const;
export const MAX_HARVESTER_LEVEL = HARVESTER_SPECS.length;

export interface TruckTierSpec {
  level: number;
  name: string;
  shortDesc: string;
  maxWeight: number; // Pine=1, Oak=2, Redwood=4
  maxFuel: number; // Liters
  fuelBurnRate: number; // Liters/sec at full cruise throttle
  driveSpeed: number;
  pickupRadius: number;
  cost: number;
}

export const TRUCK_SPECS: readonly TruckTierSpec[] = [
  {
    level: 1,
    name: 'Camion Leggero 4×4',
    shortDesc: 'Agile camioncino forestale (40 peso • serbatoio 80L)',
    maxWeight: 40,
    maxFuel: 80,
    fuelBurnRate: 1.05,
    driveSpeed: 13.5,
    pickupRadius: 3.6,
    cost: 1850,
  },
  {
    level: 2,
    name: 'Camion Medio 6×6',
    shortDesc: 'Pianale rinforzato a 6 ruote (90 peso • serbatoio 120L)',
    maxWeight: 90,
    maxFuel: 120,
    fuelBurnRate: 1.25,
    driveSpeed: 15.5,
    pickupRadius: 4.3,
    cost: 6400,
  },
  {
    level: 3,
    name: 'Camion Pesante Gigante',
    shortDesc: 'Colosso 8×8 da legname (180 peso • serbatoio 170L)',
    maxWeight: 180,
    maxFuel: 170,
    fuelBurnRate: 1.45,
    driveSpeed: 17.5,
    pickupRadius: 5.0,
    cost: 19500,
  },
] as const;
export const MAX_TRUCK_LEVEL = TRUCK_SPECS.length;

export function getTruckSpec(level: number): TruckTierSpec {
  const idx = Math.max(0, Math.min(TRUCK_SPECS.length - 1, level - 1));
  return TRUCK_SPECS[idx];
}

export function computeLogsWeight(logs: readonly TreeSpecies[]): number {
  let w = 0;
  for (let i = 0; i < logs.length; i++) {
    w += SPECIES_CONFIG[logs[i]].logWeight;
  }
  return w;
}

export const DRONE_COSTS = [4500, 10500, 22000, 44000, 82000, 145000] as const;
export const MAX_DRONES = DRONE_COSTS.length;

export const COLLECTOR_DRONE_COSTS = [9500, 21000, 42000, 78000, 135000, 220000] as const;
export const MAX_COLLECTOR_DRONES = COLLECTOR_DRONE_COSTS.length;

export interface AestheticLevelSpec {
  level: number;
  name: string;
  shortDesc: string;
  cost: number;
}

export const SAWMILL_STYLE_SPECS: readonly AestheticLevelSpec[] = [
  {
    level: 1,
    name: 'Piazzale Industriale',
    shortDesc: 'Pavimentazione curata, recinzioni in legno/metallo e scaffalature ordinate.',
    cost: 12000,
  },
  {
    level: 2,
    name: 'Capannone Potenziato',
    shortDesc: 'Travi a vista, insegna illuminata, fari da lavoro e rulli perimetrali.',
    cost: 36000,
  },
  {
    level: 3,
    name: 'Polo Industriale VIP',
    shortDesc: 'Silo segatura con condotto, ufficio vetrato annesso e luci calde perimetrali.',
    cost: 95000,
  },
] as const;
export const MAX_SAWMILL_STYLE_LEVEL = SAWMILL_STYLE_SPECS.length;

export const FUEL_STATION_STYLE_SPECS: readonly AestheticLevelSpec[] = [
  {
    level: 1,
    name: 'Piazzola Asfaltata',
    shortDesc: 'Asfalto scuro con segnaletica a terra nitida, paracolpi e colonnina rifinita.',
    cost: 10000,
  },
  {
    level: 2,
    name: 'Pensilina Illuminata',
    shortDesc: 'Pensilina completa con faretti LED, insegna luminosa alta e area taniche.',
    cost: 28000,
  },
  {
    level: 3,
    name: 'Stazione Premium',
    shortDesc: 'Seconda colonnina decorativa, totem prezzi carburante e illuminazione completa.',
    cost: 75000,
  },
] as const;
export const MAX_FUEL_STATION_STYLE_LEVEL = FUEL_STATION_STYLE_SPECS.length;

export const SPEED_UPGRADE_COSTS = [90, 260, 680, 1650, 3900, 8800] as const;
export const MAX_SPEED_LEVEL = SPEED_UPGRADE_COSTS.length;
export const SPEED_BONUS_PER_LEVEL = 0.1;

export const VALUE_UPGRADE_COSTS = [140, 420, 1150, 2900, 6800, 15500] as const;
export const MAX_VALUE_LEVEL = VALUE_UPGRADE_COSTS.length;
export const VALUE_BONUS_PER_LEVEL = 0.15;

export function getToolSpec(tier: number): ToolTierSpec {
  const idx = Math.max(0, Math.min(TOOL_TIERS.length - 1, tier - 1));
  return TOOL_TIERS[idx];
}

export function computeEffectiveCutDamage(
  tool: ToolTierSpec,
  species: TreeSpecies,
  currentHeat: number,
  axeStamina: number
): { damage: number; resistanceRatio: number; cooldownMult: number } {
  const hardness = SPECIES_CONFIG[species].hardness;
  const penetration = Math.min(1, tool.pierce / hardness);

  if (!tool.isChainsaw) {
    // Low arm stamina (< 30%) reduces axe damage and slows swing cadence
    const fatigued = axeStamina < 0.3;
    const staminaDmgFactor = fatigued ? 0.65 : 1.0;
    const cooldownMult = fatigued ? 1.45 : 1.0;
    const dmg = Math.max(2, Math.round(tool.damage * penetration * staminaDmgFactor));
    return { damage: dmg, resistanceRatio: hardness / tool.pierce, cooldownMult };
  }

  // Above 72% heat, chainsaw loses cutting push (strain penalty up to -35%)
  const heatFactor =
    currentHeat > 0.72
      ? Math.max(0.65, 1 - ((currentHeat - 0.72) / 0.28) * 0.35)
      : 1.0;
  const dmg = Math.max(3, Math.round(tool.damage * penetration * heatFactor));
  return { damage: dmg, resistanceRatio: hardness / tool.pierce, cooldownMult: 1.0 };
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
    truckLevel: number;
    droneCount: number;
    collectorDroneCount?: number;
    sawmillStyleLevel?: number;
    fuelStationStyleLevel?: number;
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
    case 'truck':
      return levels.truckLevel < MAX_TRUCK_LEVEL ? TRUCK_SPECS[levels.truckLevel].cost : null;
    case 'drone':
      return levels.droneCount < MAX_DRONES ? DRONE_COSTS[levels.droneCount] : null;
    case 'collectorDrone': {
      const c = levels.collectorDroneCount ?? 0;
      return c < MAX_COLLECTOR_DRONES ? COLLECTOR_DRONE_COSTS[c] : null;
    }
    case 'sawmillStyle': {
      const lv = levels.sawmillStyleLevel ?? 0;
      return lv < MAX_SAWMILL_STYLE_LEVEL ? SAWMILL_STYLE_SPECS[lv].cost : null;
    }
    case 'fuelStationStyle': {
      const lv = levels.fuelStationStyleLevel ?? 0;
      return lv < MAX_FUEL_STATION_STYLE_LEVEL ? FUEL_STATION_STYLE_SPECS[lv].cost : null;
    }
  }
}
