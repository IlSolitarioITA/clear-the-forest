import type { GameMode } from './constants';

/**
 * TEMPORARY DEV/TEST FLAG:
 * Set to `false` before final production release to completely remove Creative Test Mode
 * from New Game creation, HUD badges, and zero-cost unlocks without touching core game logic.
 */
export const ENABLE_CREATIVE_TEST_MODE = true;
export const CREATIVE_STARTING_MONEY = 999_999_999;

export function isCreativeTestActive(mode: GameMode): boolean {
  return ENABLE_CREATIVE_TEST_MODE && mode === 'creative';
}
