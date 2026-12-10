import { SPECIES_CONFIG, TreeSpecies } from './constants';

export type UpgradeKey = 'carry' | 'tool' | 'speed' | 'value';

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
    shortDesc: 'Testa pesante forgiata, +78% danno',
    damage: 32,
    cooldown: 0.36,
    range: 5.0,
    isChainsaw: false,
    cost: 65,
  },
  {
    tier: 3,
    name: 'Motosega Compatta',
    shortDesc: 'Taglio continuo rapido a catena',
    damage: 24,
    cooldown: 0.16,
    range: 5.3,
    isChainsaw: true,
    cost: 210,
  },
  {
    tier: 4,
    name: 'Motosega Forestale Pro',
    shortDesc: 'Alta potenza per querce e sequoie',
    damage: 45,
    cooldown: 0.13,
    range: 5.7,
    isChainsaw: true,
    cost: 580,
  },
  {
    tier: 5,
    name: 'Motosega Turbo Forestale',
    shortDesc: 'Abbattimento estremo ad alta coppia',
    damage: 88,
    cooldown: 0.1,
    range: 6.3,
    isChainsaw: true,
    cost: 1500,
  },
] as const;

export const MAX_TOOL_TIER = TOOL_TIERS.length;

export const SPEED_UPGRADE_COSTS = [40, 100, 210, 420, 780, 1400] as const;
export const MAX_SPEED_LEVEL = SPEED_UPGRADE_COSTS.length;
export const SPEED_BONUS_PER_LEVEL = 0.1; // +10% per level

export const VALUE_UPGRADE_COSTS = [50, 125, 260, 520, 980, 1800] as const;
export const MAX_VALUE_LEVEL = VALUE_UPGRADE_COSTS.length;
export const VALUE_BONUS_PER_LEVEL = 0.15; // +15% per level

export function getToolSpec(tier: number): ToolTierSpec {
  const idx = Math.max(0, Math.min(TOOL_TIERS.length - 1, tier - 1));
  return TOOL_TIERS[idx];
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
  levels: { carryLevel: number; toolTier: number; speedLevel: number; valueLevel: number }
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
  }
}

export function playUpgradeChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.setValueAtTime(659.25, now + 0.07); // E5
    osc.frequency.setValueAtTime(783.99, now + 0.14); // G5

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Ignore audio errors if autoplay policy blocks WebAudio
  }
}
