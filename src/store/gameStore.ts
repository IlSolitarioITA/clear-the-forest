import { create } from 'zustand';
import { TOTAL_TREES, type ShadowQuality } from '../config/constants';

export interface GraphicsSettings {
  renderScale: number; // 0.75 | 1.0 | 1.25 | 1.5
  shadowQuality: ShadowQuality;
  aoEnabled: boolean;
  fogDistance: number; // 180 .. 520 meters (controls fogExp2 density)
}

interface GameState {
  money: number;
  shoulderLogs: number;
  shoulderCapacity: number;
  felledCount: number;
  totalTrees: number;
  fps: number;
  settingsOpen: boolean;
  graphics: GraphicsSettings;

  setSettingsOpen: (open: boolean) => void;
  updateGraphics: (partial: Partial<GraphicsSettings>) => void;
  setFps: (fps: number) => void;
  addMoney: (amount: number) => void;
  setFelledCount: (count: number) => void;
}

export const useGameStore = create<GameState>((set) => ({
  money: 0,
  shoulderLogs: 0,
  shoulderCapacity: 5,
  felledCount: 0,
  totalTrees: TOTAL_TREES,
  fps: 60,
  settingsOpen: false,
  graphics: {
    renderScale: 1.0,
    shadowQuality: 'high',
    aoEnabled: true,
    fogDistance: 320,
  },

  setSettingsOpen: (open) => set({ settingsOpen: open }),
  updateGraphics: (partial) =>
    set((state) => ({
      graphics: { ...state.graphics, ...partial },
    })),
  setFps: (fps) => set({ fps }),
  addMoney: (amount) => set((state) => ({ money: state.money + amount })),
  setFelledCount: (felledCount) => set({ felledCount }),
}));
