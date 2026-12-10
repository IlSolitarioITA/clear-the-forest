import { create } from 'zustand';
import {
  TOTAL_TREES,
  TreeSpecies,
  type CameraMode,
  type ShadowQuality,
} from '../config/constants';
import {
  CARRY_CAPACITY_LEVELS,
  getHarvesterSpec,
  getNextUpgradeCost,
  type UpgradeKey,
} from '../config/upgrades';
import { audioEngine } from '../engine/audioEngine';
import {
  applyFelledBitmaskToForest,
  clearSaveFromStorage,
  exportSaveAsJson,
  importSaveFromJsonText,
  readBackupFromIndexedDB,
  readSaveFromStorage,
  type SavedGraphics,
  writeSaveToStorage,
} from '../engine/saveSystem';

export type GraphicsSettings = SavedGraphics;

export interface TargetTreeInfo {
  treeIdx: number;
  species: TreeSpecies;
  hp: number;
  maxHp: number;
}

// Hydrate initial state synchronously from validated localStorage BEFORE ForestRenderer mounts
const initialSave = typeof window !== 'undefined' ? readSaveFromStorage() : null;
const initialFelledCount = initialSave ? applyFelledBitmaskToForest(initialSave.felledBitmask) : 0;

const bootVolume = initialSave ? initialSave.audioVolume : 0.65;
const bootMuted = initialSave ? initialSave.audioMuted : false;

audioEngine.setVolume(bootVolume);
audioEngine.setMuted(bootMuted);

// If localStorage was empty, asynchronously check IndexedDB backup mirror and recover if present
if (typeof window !== 'undefined' && !initialSave) {
  void readBackupFromIndexedDB().then((backup) => {
    if (backup) {
      try {
        localStorage.setItem('clear-the-forest-save-v2', JSON.stringify(backup));
        window.location.reload();
      } catch {
        // Ignore if storage is disabled
      }
    }
  });
}

interface GameState {
  money: number;
  carriedLogs: TreeSpecies[];
  carryLevel: number;
  shoulderCapacity: number;
  toolTier: number;
  unlockedToolTier: number;
  speedLevel: number;
  valueLevel: number;
  harvesterLevel: number;
  harvesterCargo: TreeSpecies[];
  inHarvester: boolean;
  nearHarvester: boolean;
  droneCount: number;
  felledCount: number;
  totalTrees: number;
  fps: number;
  audioVolume: number;
  audioMuted: boolean;
  lastSavedAt: number | null;
  storageWarning: string | null;
  settingsOpen: boolean;
  upgradeModalOpen: boolean;
  legalModalOpen: boolean;
  nearUpgradeKiosk: boolean;
  cameraMode: CameraMode;
  pointerLocked: boolean;
  targetTree: TargetTreeInfo | null;
  lastEarned: { amount: number; id: number } | null;
  graphics: GraphicsSettings;

  setSettingsOpen: (open: boolean) => void;
  setUpgradeModalOpen: (open: boolean) => void;
  setLegalModalOpen: (open: boolean) => void;
  setNearUpgradeKiosk: (near: boolean) => void;
  setNearHarvester: (near: boolean) => void;
  setInHarvester: (driving: boolean) => void;
  updateGraphics: (partial: Partial<GraphicsSettings>) => void;
  setFps: (fps: number) => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
  setPointerLocked: (locked: boolean) => void;
  setTargetTree: (info: TargetTreeInfo | null) => void;
  setAudioVolume: (volume: number) => void;
  toggleAudioMuted: () => void;
  dismissStorageWarning: () => void;
  addMoney: (amount: number) => void;
  incrementFelledCount: () => void;
  pushCarriedLog: (species: TreeSpecies) => boolean;
  popCarriedLog: () => TreeSpecies | null;
  pushHarvesterLog: (species: TreeSpecies) => boolean;
  popHarvesterLog: () => TreeSpecies | null;
  buyUpgrade: (key: UpgradeKey) => boolean;
  equipToolTier: (tier: number) => void;
  saveGame: () => boolean;
  exportSave: () => void;
  importSaveJson: (jsonText: string) => { ok: boolean; error?: string };
  resetGame: () => void;
}

let earnCounter = 0;

function extractSaveFields(s: GameState) {
  return {
    money: s.money,
    carryLevel: s.carryLevel,
    toolTier: s.toolTier,
    unlockedToolTier: s.unlockedToolTier,
    speedLevel: s.speedLevel,
    valueLevel: s.valueLevel,
    harvesterLevel: s.harvesterLevel,
    droneCount: s.droneCount,
    carriedLogs: s.carriedLogs,
    harvesterCargo: s.harvesterCargo,
    audioVolume: s.audioVolume,
    audioMuted: s.audioMuted,
    graphics: s.graphics,
  };
}

export const useGameStore = create<GameState>((set, get) => ({
  money: initialSave ? initialSave.money : 0,
  carriedLogs: initialSave ? initialSave.carriedLogs : [],
  carryLevel: initialSave ? initialSave.carryLevel : 0,
  shoulderCapacity: CARRY_CAPACITY_LEVELS[initialSave ? initialSave.carryLevel : 0],
  toolTier: initialSave ? initialSave.toolTier : 1,
  unlockedToolTier: initialSave ? initialSave.unlockedToolTier : 1,
  speedLevel: initialSave ? initialSave.speedLevel : 0,
  valueLevel: initialSave ? initialSave.valueLevel : 0,
  harvesterLevel: initialSave ? initialSave.harvesterLevel : 0,
  harvesterCargo: initialSave ? initialSave.harvesterCargo : [],
  inHarvester: false,
  nearHarvester: false,
  droneCount: initialSave ? initialSave.droneCount : 0,
  felledCount: initialFelledCount,
  totalTrees: TOTAL_TREES,
  fps: 60,
  audioVolume: bootVolume,
  audioMuted: bootMuted,
  lastSavedAt: initialSave ? initialSave.savedAt : null,
  storageWarning: null,
  settingsOpen: false,
  upgradeModalOpen: false,
  legalModalOpen: false,
  nearUpgradeKiosk: false,
  cameraMode: 'third',
  pointerLocked: false,
  targetTree: null,
  lastEarned: null,
  graphics: initialSave
    ? initialSave.graphics
    : {
        renderScale: 1.0,
        shadowQuality: 'high' as ShadowQuality,
        aoEnabled: true,
        fogDistance: 360,
      },

  setSettingsOpen: (open) => {
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({
      settingsOpen: open,
      ...(open ? { upgradeModalOpen: false, legalModalOpen: false } : {}),
    });
  },
  setUpgradeModalOpen: (open) => {
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({
      upgradeModalOpen: open,
      ...(open ? { settingsOpen: false, legalModalOpen: false } : {}),
    });
  },
  setLegalModalOpen: (open) => {
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({
      legalModalOpen: open,
      ...(open ? { settingsOpen: false, upgradeModalOpen: false } : {}),
    });
  },
  setNearUpgradeKiosk: (nearUpgradeKiosk) => set({ nearUpgradeKiosk }),
  setNearHarvester: (nearHarvester) => set({ nearHarvester }),
  setInHarvester: (inHarvester) => {
    if (inHarvester && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({ inHarvester, ...(inHarvester ? { targetTree: null } : {}) });
  },
  updateGraphics: (partial) => {
    set((state) => ({
      graphics: { ...state.graphics, ...partial },
    }));
    get().saveGame();
  },
  setFps: (fps) => set({ fps }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  toggleCameraMode: () =>
    set((state) => ({
      cameraMode: state.cameraMode === 'third' ? 'first' : 'third',
    })),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setTargetTree: (targetTree) => set({ targetTree }),
  setAudioVolume: (volume) => {
    const v = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.65));
    audioEngine.unlock();
    audioEngine.setVolume(v);
    set({ audioVolume: v });
    get().saveGame();
  },
  toggleAudioMuted: () => {
    const next = !get().audioMuted;
    audioEngine.unlock();
    audioEngine.setMuted(next);
    set({ audioMuted: next });
    get().saveGame();
  },
  dismissStorageWarning: () => set({ storageWarning: null }),
  addMoney: (amount) => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    audioEngine.playCoinChime();
    set((state) => ({
      money: state.money + Math.floor(amount),
      lastEarned: { amount: Math.floor(amount), id: ++earnCounter },
    }));
  },
  incrementFelledCount: () =>
    set((state) => ({
      felledCount: Math.min(state.totalTrees, state.felledCount + 1),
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
  pushHarvesterLog: (species) => {
    const state = get();
    if (state.harvesterLevel <= 0) return false;
    const cap = getHarvesterSpec(state.harvesterLevel).cargoCapacity;
    if (state.harvesterCargo.length >= cap) return false;
    set({ harvesterCargo: [...state.harvesterCargo, species] });
    return true;
  },
  popHarvesterLog: () => {
    const state = get();
    if (state.harvesterCargo.length === 0) return null;
    const popped = state.harvesterCargo[state.harvesterCargo.length - 1];
    set({ harvesterCargo: state.harvesterCargo.slice(0, -1) });
    return popped;
  },
  buyUpgrade: (key) => {
    const s = get();
    const cost = getNextUpgradeCost(key, {
      carryLevel: s.carryLevel,
      toolTier: s.unlockedToolTier,
      speedLevel: s.speedLevel,
      valueLevel: s.valueLevel,
      harvesterLevel: s.harvesterLevel,
      droneCount: s.droneCount,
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
    } else if (key === 'harvester') {
      set({
        money: s.money - cost,
        harvesterLevel: s.harvesterLevel + 1,
      });
    } else if (key === 'drone') {
      set({
        money: s.money - cost,
        droneCount: s.droneCount + 1,
      });
    }

    audioEngine.playUpgradeChime();
    get().saveGame();
    return true;
  },
  equipToolTier: (tier) => {
    const s = get();
    if (tier >= 1 && tier <= s.unlockedToolTier) {
      set({ toolTier: tier });
      get().saveGame();
    }
  },
  saveGame: () => {
    const s = get();
    const res = writeSaveToStorage(extractSaveFields(s));
    if (res.ok) {
      set({ lastSavedAt: Date.now(), storageWarning: null });
    } else if (res.error) {
      set({ storageWarning: res.error });
    }
    return res.ok;
  },
  exportSave: () => {
    exportSaveAsJson(extractSaveFields(get()));
  },
  importSaveJson: (jsonText) => {
    const res = importSaveFromJsonText(jsonText);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    window.location.reload();
    return { ok: true };
  },
  resetGame: () => {
    clearSaveFromStorage();
    window.location.reload();
  },
}));
