import { create } from 'zustand';
import {
  TOTAL_TREES,
  TreeSpecies,
  type CameraMode,
  type ShadowQuality,
} from '../config/constants';
import {
  CARRY_CAPACITY_LEVELS,
  getNextUpgradeCost,
  playUpgradeChime,
  type UpgradeKey,
} from '../config/upgrades';

export interface GraphicsSettings {
  renderScale: number; // 0.75 | 1.0 | 1.25 | 1.5
  shadowQuality: ShadowQuality;
  aoEnabled: boolean;
  fogDistance: number; // 180 .. 520 meters
}

export interface TargetTreeInfo {
  treeIdx: number;
  species: TreeSpecies;
  hp: number;
  maxHp: number;
}

interface GameState {
  money: number;
  carriedLogs: TreeSpecies[];
  carryLevel: number;
  shoulderCapacity: number;
  toolTier: number; // Currently equipped tool tier (1..5)
  unlockedToolTier: number; // Highest unlocked tool tier (1..5)
  speedLevel: number; // 0..6
  valueLevel: number; // 0..6
  felledCount: number;
  totalTrees: number;
  fps: number;
  settingsOpen: boolean;
  upgradeModalOpen: boolean;
  nearUpgradeKiosk: boolean;
  cameraMode: CameraMode;
  pointerLocked: boolean;
  targetTree: TargetTreeInfo | null;
  lastEarned: { amount: number; id: number } | null;
  graphics: GraphicsSettings;

  setSettingsOpen: (open: boolean) => void;
  setUpgradeModalOpen: (open: boolean) => void;
  setNearUpgradeKiosk: (near: boolean) => void;
  updateGraphics: (partial: Partial<GraphicsSettings>) => void;
  setFps: (fps: number) => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
  setPointerLocked: (locked: boolean) => void;
  setTargetTree: (info: TargetTreeInfo | null) => void;
  addMoney: (amount: number) => void;
  incrementFelledCount: () => void;
  pushCarriedLog: (species: TreeSpecies) => boolean;
  popCarriedLog: () => TreeSpecies | null;
  buyUpgrade: (key: UpgradeKey) => boolean;
  equipToolTier: (tier: number) => void;
}

let earnCounter = 0;

export const useGameStore = create<GameState>((set, get) => ({
  money: 0,
  carriedLogs: [],
  carryLevel: 0,
  shoulderCapacity: CARRY_CAPACITY_LEVELS[0],
  toolTier: 1,
  unlockedToolTier: 1,
  speedLevel: 0,
  valueLevel: 0,
  felledCount: 0,
  totalTrees: TOTAL_TREES,
  fps: 60,
  settingsOpen: false,
  upgradeModalOpen: false,
  nearUpgradeKiosk: false,
  cameraMode: 'third',
  pointerLocked: false,
  targetTree: null,
  lastEarned: null,
  graphics: {
    renderScale: 1.0,
    shadowQuality: 'high',
    aoEnabled: true,
    fogDistance: 360,
  },

  setSettingsOpen: (open) => {
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({ settingsOpen: open, ...(open ? { upgradeModalOpen: false } : {}) });
  },
  setUpgradeModalOpen: (open) => {
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({ upgradeModalOpen: open, ...(open ? { settingsOpen: false } : {}) });
  },
  setNearUpgradeKiosk: (nearUpgradeKiosk) => set({ nearUpgradeKiosk }),
  updateGraphics: (partial) =>
    set((state) => ({
      graphics: { ...state.graphics, ...partial },
    })),
  setFps: (fps) => set({ fps }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  toggleCameraMode: () =>
    set((state) => ({
      cameraMode: state.cameraMode === 'third' ? 'first' : 'third',
    })),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setTargetTree: (targetTree) => set({ targetTree }),
  addMoney: (amount) =>
    set((state) => ({
      money: state.money + amount,
      lastEarned: { amount, id: ++earnCounter },
    })),
  incrementFelledCount: () =>
    set((state) => ({
      felledCount: state.felledCount + 1,
    })),
  pushCarriedLog: (species) => {
    const state = get();
    if (state.carriedLogs.length >= state.shoulderCapacity) return false;
    set({ carriedLogs: [...state.carriedLogs, species] });
    return true;
  },
  popCarriedLog: () => {
    const state = get();
    if (state.carriedLogs.length === 0) return null;
    const popped = state.carriedLogs[state.carriedLogs.length - 1];
    set({ carriedLogs: state.carriedLogs.slice(0, -1) });
    return popped;
  },
  buyUpgrade: (key) => {
    const s = get();
    const cost = getNextUpgradeCost(key, {
      carryLevel: s.carryLevel,
      toolTier: s.unlockedToolTier,
      speedLevel: s.speedLevel,
      valueLevel: s.valueLevel,
    });
    if (cost === null || s.money < cost) return false;

    if (key === 'carry') {
      const nextLevel = s.carryLevel + 1;
      set({
        money: s.money - cost,
        carryLevel: nextLevel,
        shoulderCapacity: CARRY_CAPACITY_LEVELS[nextLevel],
      });
    } else if (key === 'tool') {
      const nextTier = s.unlockedToolTier + 1;
      set({
        money: s.money - cost,
        unlockedToolTier: nextTier,
        toolTier: nextTier,
      });
    } else if (key === 'speed') {
      set({
        money: s.money - cost,
        speedLevel: s.speedLevel + 1,
      });
    } else if (key === 'value') {
      set({
        money: s.money - cost,
        valueLevel: s.valueLevel + 1,
      });
    }

    playUpgradeChime();
    return true;
  },
  equipToolTier: (tier) => {
    const s = get();
    if (tier >= 1 && tier <= s.unlockedToolTier) {
      set({ toolTier: tier });
    }
  },
}));
