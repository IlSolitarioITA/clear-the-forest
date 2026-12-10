import { create } from 'zustand';
import {
  HARVESTER_MAX_FUEL,
  JERRYCAN_COST,
  JERRYCAN_FUEL_AMOUNT,
  MAX_JERRYCANS,
  PUMP_COST_PER_LITER,
  SPECIES_CONFIG,
  TOTAL_TREES,
  TreeSpecies,
  type CameraMode,
  type GameMode,
  type ShadowQuality,
} from '../config/constants';
import {
  CARRY_CAPACITY_LEVELS,
  computeLogsWeight,
  getHarvesterSpec,
  getNextUpgradeCost,
  getTruckSpec,
  type UpgradeKey,
} from '../config/upgrades';
import { audioEngine } from '../engine/audioEngine';
import {
  applyForestBitmasks,
  deleteSlotFromStorage,
  exportSlotPayloadAsJson,
  getSessionActiveSlot,
  importJsonIntoSlot,
  listSaveSlots,
  migrateLegacySaveIfNeeded,
  readSlotFromStorage,
  setSessionActiveSlot,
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
  isStump?: boolean;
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

// Auto-recover active in-game session on HMR / page refresh (F5) without kicking back to Home Page
const bootSessionSlot = typeof window !== 'undefined' ? getSessionActiveSlot() : null;
const bootSavedData = bootSessionSlot !== null ? readSlotFromStorage(bootSessionSlot) : null;
const bootForestCounts = bootSavedData
  ? applyForestBitmasks(bootSavedData.felledBitmask, bootSavedData.clearedBitmask)
  : { felledCount: 0, stumpsClearedCount: 0 };

if (bootSavedData) {
  audioEngine.setVolume(bootSavedData.audioVolume);
  audioEngine.setMuted(bootSavedData.audioMuted);
}

function resetDynamicWorldPools() {
  worldSim.playerPos.set(0, 0, 12);
  worldSim.playerYaw = Math.PI;
  worldSim.harvesterPos.set(-11.5, 0, 11.5);
  worldSim.harvesterYaw = 0.45;
  worldSim.truckPos.set(12.8, 0, 9.5);
  worldSim.truckYaw = -0.6;
  worldSim.felledQueue.length = 0;
  worldSim.clearedQueue.length = 0;
  worldSim.shakingTrees.clear();
  for (const f of worldSim.fallingTrees) f.active = false;
  for (const g of worldSim.groundLogs) g.active = false;
  for (const fl of worldSim.flyingLogs) fl.active = false;
  for (const lp of worldSim.leafParticles) lp.active = false;
}

interface GameState {
  appScreen: AppScreen;
  activeSlotId: number;
  slotName: string;
  playerName: string;
  gameMode: GameMode;
  saveSlots: SaveSlotSummary[];
  forestRevision: number;
  minimapExpanded: boolean;
  edgeMeme: { text: string; id: number } | null;

  money: number;
  carriedLogs: TreeSpecies[];
  carryLevel: number;
  shoulderCapacity: number;
  toolTier: number;
  unlockedToolTier: number;
  toolHeat: number; // 0..1 quantized for chainsaw HUD bar
  toolOverheated: boolean;
  axeStamina: number; // 0..1 quantized for axe arm stamina HUD bar
  axeExhausted: boolean;
  speedLevel: number;
  valueLevel: number;
  harvesterLevel: number;
  harvesterFuel: number; // 0..100
  jerrycans: number; // 0..5 portable fuel cans
  harvesterCargo: TreeSpecies[];
  inHarvester: boolean;
  nearHarvester: boolean;
  inFuelZone: boolean;
  truckLevel: number; // 0..3
  truckCargo: TreeSpecies[];
  inTruck: boolean;
  nearTruck: boolean;
  droneCount: number;
  felledCount: number;
  stumpsClearedCount: number;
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
  startNewGameInSlot: (
    slotId: number,
    mode?: GameMode,
    slotName?: string,
    playerName?: string
  ) => void;
  deleteSlot: (slotId: number) => void;
  exportSlot: (slotId: number) => void;
  importIntoSlot: (slotId: number, jsonText: string) => { ok: boolean; error?: string };
  returnToHome: () => void;
  toggleMinimapExpanded: () => void;
  triggerEdgeMeme: () => void;

  setSettingsOpen: (open: boolean) => void;
  setUpgradeModalOpen: (open: boolean) => void;
  setLegalModalOpen: (open: boolean) => void;
  setNearUpgradeKiosk: (near: boolean) => void;
  setNearHarvester: (near: boolean) => void;
  setInHarvester: (driving: boolean) => void;
  setNearTruck: (near: boolean) => void;
  setInTruck: (driving: boolean) => void;
  setInFuelZone: (inZone: boolean) => void;
  setToolHeatState: (heat: number, overheated: boolean) => void;
  setAxeStaminaState: (stamina: number, exhausted: boolean) => void;
  consumeHarvesterFuel: (amount: number) => void;
  refuelHarvesterAtPump: (liters: number) => boolean;
  buyJerrycan: () => boolean;
  useJerrycan: () => boolean;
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
  incrementStumpsClearedCount: () => void;
  pushCarriedLog: (species: TreeSpecies) => boolean;
  popCarriedLog: () => TreeSpecies | null;
  pushHarvesterLog: (species: TreeSpecies) => boolean;
  popHarvesterLog: () => TreeSpecies | null;
  pushTruckLog: (species: TreeSpecies) => boolean;
  popTruckLog: () => TreeSpecies | null;
  buyUpgrade: (key: UpgradeKey) => boolean;
  equipToolTier: (tier: number) => void;
  saveGame: () => boolean;
  exportSave: () => void;
  importSaveJson: (jsonText: string) => { ok: boolean; error?: string };
  resetGame: () => void;
}

let earnCounter = 0;
let memeCounter = 0;
let lastMemeMs = 0;
let lastActionSaveMs = 0;

const EDGE_MEMES = [
  'Il tuo lavoro non è ancora finito… dove pensi di andare?',
  'Ci sono ancora alberi da abbattere qui dentro! Torna indietro, boscaiolo!',
  'Oltre questo confine c’è solo il vuoto… e la segheria ti aspetta!',
  'Fuga respinta! La foresta da 10.000 alberi non si taglia da sola.',
] as const;

function scheduleActionSave(saveFn: () => boolean) {
  const now = Date.now();
  if (now - lastActionSaveMs >= 3000) {
    lastActionSaveMs = now;
    saveFn();
  }
}

function extractSaveFields(s: GameState) {
  return {
    slotName: s.slotName,
    playerName: s.playerName,
    gameMode: s.gameMode,
    felledCount: s.felledCount,
    stumpsClearedCount: s.stumpsClearedCount,
    money: s.money,
    carryLevel: s.carryLevel,
    toolTier: s.toolTier,
    unlockedToolTier: s.unlockedToolTier,
    speedLevel: s.speedLevel,
    valueLevel: s.valueLevel,
    harvesterLevel: s.harvesterLevel,
    harvesterFuel: s.harvesterFuel,
    jerrycans: s.jerrycans,
    truckLevel: s.truckLevel,
    droneCount: s.droneCount,
    carriedLogs: s.carriedLogs,
    harvesterCargo: s.harvesterCargo,
    truckCargo: s.truckCargo,
    audioVolume: s.audioVolume,
    audioMuted: s.audioMuted,
    graphics: s.graphics,
  };
}

export const useGameStore = create<GameState>((set, get) => ({
  appScreen: bootSavedData ? 'playing' : 'home',
  activeSlotId: bootSessionSlot ?? 0,
  slotName: bootSavedData ? bootSavedData.slotName : 'Foresta #1',
  playerName: bootSavedData ? bootSavedData.playerName : 'Boscaiolo',
  gameMode: bootSavedData ? bootSavedData.gameMode : 'classic',
  saveSlots: typeof window !== 'undefined' ? listSaveSlots() : [],
  forestRevision: 0,
  minimapExpanded: false,
  edgeMeme: null,

  money: bootSavedData ? bootSavedData.money : 0,
  carriedLogs: bootSavedData ? bootSavedData.carriedLogs : [],
  carryLevel: bootSavedData ? bootSavedData.carryLevel : 0,
  shoulderCapacity: CARRY_CAPACITY_LEVELS[bootSavedData ? bootSavedData.carryLevel : 0],
  toolTier: bootSavedData ? bootSavedData.toolTier : 1,
  unlockedToolTier: bootSavedData ? bootSavedData.unlockedToolTier : 1,
  toolHeat: 0,
  toolOverheated: false,
  axeStamina: 1,
  axeExhausted: false,
  speedLevel: bootSavedData ? bootSavedData.speedLevel : 0,
  valueLevel: bootSavedData ? bootSavedData.valueLevel : 0,
  harvesterLevel: bootSavedData ? bootSavedData.harvesterLevel : 0,
  harvesterFuel: bootSavedData ? bootSavedData.harvesterFuel : HARVESTER_MAX_FUEL,
  jerrycans: bootSavedData ? bootSavedData.jerrycans : 0,
  harvesterCargo: bootSavedData ? bootSavedData.harvesterCargo : [],
  inHarvester: false,
  nearHarvester: false,
  inFuelZone: false,
  truckLevel: bootSavedData ? bootSavedData.truckLevel : 0,
  truckCargo: bootSavedData ? bootSavedData.truckCargo : [],
  inTruck: false,
  nearTruck: false,
  droneCount: bootSavedData ? bootSavedData.droneCount : 0,
  felledCount: bootForestCounts.felledCount,
  stumpsClearedCount: bootForestCounts.stumpsClearedCount,
  totalTrees: TOTAL_TREES,
  fps: 60,
  audioVolume: bootSavedData ? bootSavedData.audioVolume : 0.65,
  audioMuted: bootSavedData ? bootSavedData.audioMuted : false,
  lastSavedAt: bootSavedData ? bootSavedData.savedAt : null,
  storageWarning: null,
  settingsOpen: false,
  upgradeModalOpen: false,
  legalModalOpen: false,
  nearUpgradeKiosk: false,
  cameraMode: 'third',
  pointerLocked: false,
  targetTree: null,
  lastEarned: null,
  graphics: bootSavedData ? bootSavedData.graphics : DEFAULT_GRAPHICS,

  refreshSaveSlots: () => set({ saveSlots: listSaveSlots() }),

  loadSlot: (slotId) => {
    audioEngine.unlock();
    const data = readSlotFromStorage(slotId);
    if (!data) {
      get().startNewGameInSlot(slotId);
      return;
    }

    resetDynamicWorldPools();
    setSessionActiveSlot(slotId);
    const { felledCount: felled, stumpsClearedCount: stumps } = applyForestBitmasks(
      data.felledBitmask,
      data.clearedBitmask
    );
    audioEngine.setVolume(data.audioVolume);
    audioEngine.setMuted(data.audioMuted);

    set((s) => ({
      appScreen: 'playing',
      activeSlotId: slotId,
      slotName: data.slotName,
      playerName: data.playerName,
      gameMode: data.gameMode,
      forestRevision: s.forestRevision + 1,
      money: data.money,
      carriedLogs: data.carriedLogs,
      carryLevel: data.carryLevel,
      shoulderCapacity: CARRY_CAPACITY_LEVELS[data.carryLevel],
      toolTier: data.toolTier,
      unlockedToolTier: data.unlockedToolTier,
      toolHeat: 0,
      toolOverheated: false,
      axeStamina: 1,
      axeExhausted: false,
      speedLevel: data.speedLevel,
      valueLevel: data.valueLevel,
      harvesterLevel: data.harvesterLevel,
      harvesterFuel: data.harvesterFuel,
      jerrycans: data.jerrycans,
      harvesterCargo: data.harvesterCargo,
      inHarvester: false,
      nearHarvester: false,
      inFuelZone: false,
      truckLevel: data.truckLevel,
      truckCargo: data.truckCargo,
      inTruck: false,
      nearTruck: false,
      droneCount: data.droneCount,
      felledCount: felled,
      stumpsClearedCount: stumps,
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

  startNewGameInSlot: (slotId, mode = 'classic', customSlotName, customPlayerName) => {
    audioEngine.unlock();
    resetDynamicWorldPools();
    setSessionActiveSlot(slotId);
    applyForestBitmasks('', '');

    const cleanSlot = customSlotName?.trim().slice(0, 32) || `Foresta #${slotId + 1}`;
    const cleanPlayer = customPlayerName?.trim().slice(0, 24) || 'Boscaiolo';

    set((s) => ({
      appScreen: 'playing',
      activeSlotId: slotId,
      slotName: cleanSlot,
      playerName: cleanPlayer,
      gameMode: mode,
      forestRevision: s.forestRevision + 1,
      money: 0,
      carriedLogs: [],
      carryLevel: 0,
      shoulderCapacity: CARRY_CAPACITY_LEVELS[0],
      toolTier: 1,
      unlockedToolTier: 1,
      toolHeat: 0,
      toolOverheated: false,
      axeStamina: 1,
      axeExhausted: false,
      speedLevel: 0,
      valueLevel: 0,
      harvesterLevel: 0,
      harvesterFuel: HARVESTER_MAX_FUEL,
      jerrycans: 0,
      harvesterCargo: [],
      inHarvester: false,
      nearHarvester: false,
      inFuelZone: false,
      truckLevel: 0,
      truckCargo: [],
      inTruck: false,
      nearTruck: false,
      droneCount: 0,
      felledCount: 0,
      stumpsClearedCount: 0,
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
    setSessionActiveSlot(null);
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    audioEngine.updateHarvesterEngine(false, 0, false);
    audioEngine.updateChainsawAudio(false, false, false, false, 1);
    set({
      appScreen: 'home',
      inHarvester: false,
      inTruck: false,
      settingsOpen: false,
      upgradeModalOpen: false,
      legalModalOpen: false,
      targetTree: null,
      saveSlots: listSaveSlots(),
    });
  },
  toggleMinimapExpanded: () => set((s) => ({ minimapExpanded: !s.minimapExpanded })),
  triggerEdgeMeme: () => {
    const now = Date.now();
    if (now - lastMemeMs < 6000) return;
    lastMemeMs = now;
    const text = EDGE_MEMES[memeCounter % EDGE_MEMES.length];
    memeCounter += 1;
    audioEngine.playWarningBeep();
    set({ edgeMeme: { text, id: memeCounter } });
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
    set({
      inHarvester,
      ...(inHarvester ? { inTruck: false, targetTree: null } : { inFuelZone: false }),
    });
  },
  setNearTruck: (nearTruck) => set({ nearTruck }),
  setInTruck: (inTruck) => {
    if (inTruck && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({ inTruck, ...(inTruck ? { inHarvester: false, targetTree: null } : {}) });
  },
  setInFuelZone: (inFuelZone) => set({ inFuelZone }),
  setToolHeatState: (toolHeat, toolOverheated) => set({ toolHeat, toolOverheated }),
  setAxeStaminaState: (axeStamina, axeExhausted) => set({ axeStamina, axeExhausted }),
  consumeHarvesterFuel: (amount) => {
    if (amount <= 0) return;
    set((s) => ({
      harvesterFuel: Math.max(0, s.harvesterFuel - amount),
    }));
  },
  refuelHarvesterAtPump: (liters) => {
    const s = get();
    const needed = HARVESTER_MAX_FUEL - s.harvesterFuel;
    if (needed <= 0.05) return false;
    const toAdd = Math.min(needed, liters);
    const cost = Math.ceil(toAdd * PUMP_COST_PER_LITER);
    if (s.money < cost) return false;
    set({
      money: s.money - cost,
      harvesterFuel: Math.min(HARVESTER_MAX_FUEL, s.harvesterFuel + toAdd),
    });
    return true;
  },
  buyJerrycan: () => {
    const s = get();
    if (s.harvesterLevel <= 0 || s.jerrycans >= MAX_JERRYCANS || s.money < JERRYCAN_COST) {
      return false;
    }
    audioEngine.playUpgradeChime();
    set({
      money: s.money - JERRYCAN_COST,
      jerrycans: s.jerrycans + 1,
    });
    get().saveGame();
    return true;
  },
  useJerrycan: () => {
    const s = get();
    if (s.jerrycans <= 0 || s.harvesterFuel >= HARVESTER_MAX_FUEL - 0.5) return false;
    audioEngine.playLogOffload();
    set({
      jerrycans: s.jerrycans - 1,
      harvesterFuel: Math.min(HARVESTER_MAX_FUEL, s.harvesterFuel + JERRYCAN_FUEL_AMOUNT),
    });
    get().saveGame();
    return true;
  },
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
    scheduleActionSave(() => get().saveGame());
  },
  incrementFelledCount: () => {
    set((state) => ({
      felledCount: Math.min(state.totalTrees, state.felledCount + 1),
    }));
    scheduleActionSave(() => get().saveGame());
  },
  incrementStumpsClearedCount: () => {
    set((state) => ({
      stumpsClearedCount: Math.min(state.totalTrees, state.stumpsClearedCount + 1),
    }));
    scheduleActionSave(() => get().saveGame());
  },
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
  pushTruckLog: (species) => {
    const state = get();
    if (state.truckLevel <= 0) return false;
    const maxW = getTruckSpec(state.truckLevel).maxWeight;
    const curW = computeLogsWeight(state.truckCargo);
    if (curW + SPECIES_CONFIG[species].logWeight > maxW) return false;
    audioEngine.playLogPickup();
    set({ truckCargo: [...state.truckCargo, species] });
    return true;
  },
  popTruckLog: () => {
    const state = get();
    if (state.truckCargo.length === 0) return null;
    audioEngine.playLogOffload();
    const popped = state.truckCargo[state.truckCargo.length - 1];
    set({ truckCargo: state.truckCargo.slice(0, -1) });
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
      truckLevel: s.truckLevel,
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
    } else if (key === 'truck') {
      set({
        money: s.money - cost,
        truckLevel: s.truckLevel + 1,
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
    s.startNewGameInSlot(s.activeSlotId, s.gameMode);
  },
}));
