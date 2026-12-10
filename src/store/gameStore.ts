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
  deleteSlotFromStorage,
  exportSlotPayloadAsJson,
  importJsonIntoSlot,
  listSaveSlots,
  migrateLegacySaveIfNeeded,
  readSlotFromStorage,
  type SavedGraphics,
  type SaveSlotSummary,
  writeSlotToStorage,
} from '../engine/saveSystem';
import { worldSim } from '../engine/worldSim';

export type GraphicsSettings = SavedGraphics;
export type AppScreen = 'home' | 'playing';

export interface TargetTreeInfo {
  treeIdx: number;
  species: TreeSpecies;
  hp: number;
  maxHp: number;
}

const DEFAULT_GRAPHICS: GraphicsSettings = {
  renderScale: 1.0,
  shadowQuality: 'high' as ShadowQuality,
  aoEnabled: true,
  fogDistance: 360,
};

if (typeof window !== 'undefined') {
  migrateLegacySaveIfNeeded();
}

function resetDynamicWorldPools() {
  worldSim.playerPos.set(0, 0, 12);
  worldSim.playerYaw = Math.PI;
  worldSim.harvesterPos.set(-11.5, 0, 11.5);
  worldSim.harvesterYaw = 0.45;
  worldSim.felledQueue.length = 0;
  worldSim.shakingTrees.clear();
  for (const f of worldSim.fallingTrees) f.active = false;
  for (const g of worldSim.groundLogs) g.active = false;
  for (const fl of worldSim.flyingLogs) fl.active = false;
  for (const lp of worldSim.leafParticles) lp.active = false;
}

interface GameState {
  appScreen: AppScreen;
  activeSlotId: number;
  saveSlots: SaveSlotSummary[];
  forestRevision: number;

  money: number;
  carriedLogs: TreeSpecies[];
  carryLevel: number;
  shoulderCapacity: number;
  toolTier: number;
  unlockedToolTier: number;
  toolHeat: number; // 0..1 quantized for HUD bar
  toolOverheated: boolean;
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

  refreshSaveSlots: () => void;
  loadSlot: (slotId: number) => void;
  startNewGameInSlot: (slotId: number) => void;
  deleteSlot: (slotId: number) => void;
  exportSlot: (slotId: number) => void;
  importIntoSlot: (slotId: number, jsonText: string) => { ok: boolean; error?: string };
  returnToHome: () => void;

  setSettingsOpen: (open: boolean) => void;
  setUpgradeModalOpen: (open: boolean) => void;
  setLegalModalOpen: (open: boolean) => void;
  setNearUpgradeKiosk: (near: boolean) => void;
  setNearHarvester: (near: boolean) => void;
  setInHarvester: (driving: boolean) => void;
  setToolHeatState: (heat: number, overheated: boolean) => void;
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
    felledCount: s.felledCount,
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
  appScreen: 'home',
  activeSlotId: 0,
  saveSlots: typeof window !== 'undefined' ? listSaveSlots() : [],
  forestRevision: 0,

  money: 0,
  carriedLogs: [],
  carryLevel: 0,
  shoulderCapacity: CARRY_CAPACITY_LEVELS[0],
  toolTier: 1,
  unlockedToolTier: 1,
  toolHeat: 0,
  toolOverheated: false,
  speedLevel: 0,
  valueLevel: 0,
  harvesterLevel: 0,
  harvesterCargo: [],
  inHarvester: false,
  nearHarvester: false,
  droneCount: 0,
  felledCount: 0,
  totalTrees: TOTAL_TREES,
  fps: 60,
  audioVolume: 0.65,
  audioMuted: false,
  lastSavedAt: null,
  storageWarning: null,
  settingsOpen: false,
  upgradeModalOpen: false,
  legalModalOpen: false,
  nearUpgradeKiosk: false,
  cameraMode: 'third',
  pointerLocked: false,
  targetTree: null,
  lastEarned: null,
  graphics: DEFAULT_GRAPHICS,

  refreshSaveSlots: () => set({ saveSlots: listSaveSlots() }),

  loadSlot: (slotId) => {
    audioEngine.unlock();
    const data = readSlotFromStorage(slotId);
    if (!data) {
      get().startNewGameInSlot(slotId);
      return;
    }

    resetDynamicWorldPools();
    const felled = applyFelledBitmaskToForest(data.felledBitmask);
    audioEngine.setVolume(data.audioVolume);
    audioEngine.setMuted(data.audioMuted);

    set((s) => ({
      appScreen: 'playing',
      activeSlotId: slotId,
      forestRevision: s.forestRevision + 1,
      money: data.money,
      carriedLogs: data.carriedLogs,
      carryLevel: data.carryLevel,
      shoulderCapacity: CARRY_CAPACITY_LEVELS[data.carryLevel],
      toolTier: data.toolTier,
      unlockedToolTier: data.unlockedToolTier,
      toolHeat: 0,
      toolOverheated: false,
      speedLevel: data.speedLevel,
      valueLevel: data.valueLevel,
      harvesterLevel: data.harvesterLevel,
      harvesterCargo: data.harvesterCargo,
      inHarvester: false,
      nearHarvester: false,
      droneCount: data.droneCount,
      felledCount: felled,
      audioVolume: data.audioVolume,
      audioMuted: data.audioMuted,
      lastSavedAt: data.savedAt,
      graphics: data.graphics,
      settingsOpen: false,
      upgradeModalOpen: false,
      legalModalOpen: false,
      targetTree: null,
      cameraMode: 'third',
    }));
  },

  startNewGameInSlot: (slotId) => {
    audioEngine.unlock();
    resetDynamicWorldPools();
    applyFelledBitmaskToForest('');

    set((s) => ({
      appScreen: 'playing',
      activeSlotId: slotId,
      forestRevision: s.forestRevision + 1,
      money: 0,
      carriedLogs: [],
      carryLevel: 0,
      shoulderCapacity: CARRY_CAPACITY_LEVELS[0],
      toolTier: 1,
      unlockedToolTier: 1,
      toolHeat: 0,
      toolOverheated: false,
      speedLevel: 0,
      valueLevel: 0,
      harvesterLevel: 0,
      harvesterCargo: [],
      inHarvester: false,
      nearHarvester: false,
      droneCount: 0,
      felledCount: 0,
      lastSavedAt: Date.now(),
      settingsOpen: false,
      upgradeModalOpen: false,
      legalModalOpen: false,
      targetTree: null,
      cameraMode: 'third',
    }));
    get().saveGame();
  },

  deleteSlot: (slotId) => {
    deleteSlotFromStorage(slotId);
    set({ saveSlots: listSaveSlots() });
  },

  exportSlot: (slotId) => {
    const data = readSlotFromStorage(slotId);
    if (data) {
      exportSlotPayloadAsJson(slotId, data);
    }
  },

  importIntoSlot: (slotId, jsonText) => {
    const res = importJsonIntoSlot(slotId, jsonText);
    if (!res.ok) return { ok: false, error: res.error };
    set({ saveSlots: listSaveSlots() });
    return { ok: true };
  },

  returnToHome: () => {
    if (get().appScreen === 'playing') {
      get().saveGame();
    }
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    audioEngine.updateHarvesterEngine(false, 0, false);
    audioEngine.updateChainsawAudio(false, false, false, false, 1);
    set({
      appScreen: 'home',
      inHarvester: false,
      settingsOpen: false,
      upgradeModalOpen: false,
      legalModalOpen: false,
      targetTree: null,
      saveSlots: listSaveSlots(),
    });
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
  setToolHeatState: (toolHeat, toolOverheated) => set({ toolHeat, toolOverheated }),
  updateGraphics: (partial) => {
    set((state) => ({
      graphics: { ...state.graphics, ...partial },
    }));
    if (get().appScreen === 'playing') get().saveGame();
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
    if (get().appScreen === 'playing') get().saveGame();
  },
  toggleAudioMuted: () => {
    const next = !get().audioMuted;
    audioEngine.unlock();
    audioEngine.setMuted(next);
    set({ audioMuted: next });
    if (get().appScreen === 'playing') get().saveGame();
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
    if (state.carriedLogs.length >= state.shoulderCapacity) {
      return false;
    }
    audioEngine.playLogPickup();
    const nextLen = state.carriedLogs.length + 1;
    if (nextLen >= state.shoulderCapacity) {
      audioEngine.playWarningBeep();
    }
    set({ carriedLogs: [...state.carriedLogs, species] });
    return true;
  },
  popCarriedLog: () => {
    const state = get();
    if (state.carriedLogs.length === 0) return null;
    audioEngine.playLogOffload();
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
    audioEngine.playLogOffload();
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
        toolHeat: 0,
        toolOverheated: false,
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
      set({ toolTier: tier, toolHeat: 0, toolOverheated: false });
      get().saveGame();
    }
  },
  saveGame: () => {
    const s = get();
    const res = writeSlotToStorage(s.activeSlotId, extractSaveFields(s));
    if (res.ok) {
      set({ lastSavedAt: Date.now(), storageWarning: null, saveSlots: listSaveSlots() });
    } else if (res.error) {
      set({ storageWarning: res.error });
    }
    return res.ok;
  },
  exportSave: () => {
    const s = get();
    s.saveGame();
    s.exportSlot(s.activeSlotId);
  },
  importSaveJson: (jsonText) => {
    const s = get();
    const res = s.importIntoSlot(s.activeSlotId, jsonText);
    if (!res.ok) return res;
    s.loadSlot(s.activeSlotId);
    return { ok: true };
  },
  resetGame: () => {
    const s = get();
    s.startNewGameInSlot(s.activeSlotId);
  },
}));
