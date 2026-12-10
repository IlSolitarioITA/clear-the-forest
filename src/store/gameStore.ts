import { create } from 'zustand';
import {
  CABIN_FLOOR_Y,
  CABIN_X,
  CABIN_Z,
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
  CREATIVE_STARTING_MONEY,
  isCreativeTestActive,
} from '../config/devFlags';
import {
  DEFAULT_KEYBINDINGS,
  loadKeybindings,
  saveKeybindings,
  type KeyAction,
  type KeybindingsMap,
} from '../config/keybindings';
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
export type PlayerLocation = 'valley' | 'cabin';
export type CabinSeatId = 'sofa' | 'armchair' | 'terrace_bench';
export type HotbarSlot = 1 | 2;
export type PumpNozzleState = 'holstered' | 'held' | 'inserted_truck' | 'inserted_harvester';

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
  jerrycanFuel: number; // 0..JERRYCAN_FUEL_AMOUNT remaining in active can
  activeHotbarSlot: HotbarSlot;
  pumpNozzleState: PumpNozzleState;
  pumpSessionLiters: number;
  pumpSessionCost: number;
  fuelInteractionPrompt: string | null;
  fuelNotice: { text: string; id: number } | null;
  harvesterCargo: TreeSpecies[];
  inHarvester: boolean;
  nearHarvester: boolean;
  inFuelZone: boolean;
  truckLevel: number; // 0..3
  truckFuel: number;
  truckCargo: TreeSpecies[];
  inTruck: boolean;
  nearTruck: boolean;
  droneCount: number;
  collectorDroneCount: number;
  sawmillStyleLevel: number;
  fuelStationStyleLevel: number;
  totalWoodGenerated: number;
  totalWoodSold: number;
  isVictoryReady: boolean;
  endingCompleted: boolean;
  playerLocation: PlayerLocation;
  peppinoDialogOpen: boolean;
  teleportFading: boolean;
  cabinSeatId: CabinSeatId | null;
  teaDrinkActive: boolean;
  binocularsActive: boolean;
  binocularsZoom: number;
  cabinPrompt: string | null;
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
  showFps: boolean;
  npcDialogue: { text: string; id: number } | null;
  graphics: GraphicsSettings;
  keybindings: KeybindingsMap;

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
  setPeppinoDialogOpen: (open: boolean) => void;
  setCabinSeatId: (seat: CabinSeatId | null) => void;
  setTeaDrinkActive: (active: boolean) => void;
  setBinocularsActive: (active: boolean) => void;
  setBinocularsZoom: (zoom: number) => void;
  setCabinPrompt: (prompt: string | null) => void;
  teleportToCabin: () => void;
  teleportToValley: () => void;
  devForceVictoryReady: () => void;
  setNearUpgradeKiosk: (near: boolean) => void;
  setNearHarvester: (near: boolean) => void;
  setInHarvester: (driving: boolean) => void;
  setNearTruck: (near: boolean) => void;
  setInTruck: (driving: boolean) => void;
  setInFuelZone: (inZone: boolean) => void;
  setActiveHotbarSlot: (slot: HotbarSlot) => void;
  setPumpNozzleState: (next: PumpNozzleState) => void;
  setFuelInteractionPrompt: (prompt: string | null) => void;
  triggerFuelNotice: (text: string) => void;
  resetPumpSession: () => void;
  pourJerrycanFuel: (target: 'truck' | 'harvester', liters: number) => boolean;
  setToolHeatState: (heat: number, overheated: boolean) => void;
  setAxeStaminaState: (stamina: number, exhausted: boolean) => void;
  consumeHarvesterFuel: (amount: number) => void;
  refuelHarvesterAtPump: (liters: number) => boolean;
  consumeTruckFuel: (amount: number) => void;
  refuelTruckAtPump: (liters: number) => boolean;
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
  addWoodGenerated: (count: number) => void;
  addWoodSold: (count: number) => void;
  incrementFelledCount: () => void;
  incrementStumpsClearedCount: () => void;
  pushCarriedLog: (species: TreeSpecies) => boolean;
  popCarriedLog: () => TreeSpecies | null;
  pushHarvesterLog: (species: TreeSpecies) => boolean;
  popHarvesterLog: () => TreeSpecies | null;
  pushTruckLog: (species: TreeSpecies) => boolean;
  popTruckLog: () => TreeSpecies | null;
  loadCarriedLogsIntoTruck: () => TreeSpecies[];
  setKeybinding: (action: KeyAction, code: string) => void;
  resetKeybindings: () => void;
  toggleShowFps: () => void;
  triggerNpcDialogue: (category: 'greet' | 'buy' | 'buyVehicle' | 'browse' | 'broke') => void;
  buyUpgrade: (key: UpgradeKey) => boolean;
  equipToolTier: (tier: number) => void;
  saveGame: () => boolean;
  exportSave: () => void;
  importSaveJson: (jsonText: string) => { ok: boolean; error?: string };
  resetGame: () => void;
}

let earnCounter = 0;
let memeCounter = 0;
let fuelNoticeCounter = 0;
let npcDialogueCounter = 0;
let lastNpcDialogueMs = 0;
let lastMemeMs = 0;

const NPC_LINES = {
  greet: [
    'Ehilà boscaiolo! Ti sei già stancato o vuoi comprare qualcosa?',
    'Con quell’attrezzo lì finisci nel 2030, campione!',
    'Guarda che i 10.000 alberi non cadono da soli! Dai un’occhiata qui.',
    'Benvenuto al Chiosco! Hai portato soldi o solo segatura?',
  ],
  buy: [
    'Oh, finalmente uno che apre il portafoglio!',
    'Ottima scelta! Adesso sì che quei tronchi tremeranno.',
    'Soldi ben spesi, boscaiolo! Torna quando vuoi esagerare.',
  ],
  buyVehicle: [
    'Bel mezzo! Cerca solo di non parcheggiarlo dentro il primo pino!',
    'Adesso si fa sul serio! Ricordati di fare benzina alla pompa, eh.',
    'Chiavi in mano! Non rigarmi la carrozzeria contro le sequoie!',
  ],
  browse: [
    'Solo un’occhiata, eh? Torna quando hai tagliato un po’ di legna vera!',
    'Guardare è gratis, ma la motosega non si paga con gli sguardi!',
    'Va bene, va bene… ci vediamo quando ti stufi dell’ascia!',
  ],
  broke: [
    'Tasche vuote, campione! Vai a buttare giù qualche pino prima.',
    'Mi sa che qui mancano un po’ di verdoni… la foresta ti aspetta!',
  ],
} as const;
let lastActionSaveMs = 0;
let lastVehicleToggleMs = 0;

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

function computeVictoryReady(
  gameMode: GameMode,
  felledCount: number,
  stumpsClearedCount: number,
  totalTrees: number,
  totalWoodGenerated: number,
  totalWoodSold: number
): boolean {
  const treesDone =
    gameMode === 'total'
      ? felledCount >= totalTrees && stumpsClearedCount >= totalTrees
      : felledCount >= totalTrees;
  if (!treesDone) return false;
  if (totalWoodGenerated <= 0) return false;
  return totalWoodSold / totalWoodGenerated >= 0.85;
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
    jerrycanFuel: s.jerrycanFuel,
    truckLevel: s.truckLevel,
    truckFuel: s.truckFuel,
    droneCount: s.droneCount,
    collectorDroneCount: s.collectorDroneCount,
    sawmillStyleLevel: s.sawmillStyleLevel,
    fuelStationStyleLevel: s.fuelStationStyleLevel,
    totalWoodGenerated: s.totalWoodGenerated,
    totalWoodSold: s.totalWoodSold,
    endingCompleted: s.endingCompleted,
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
  jerrycanFuel: bootSavedData
    ? bootSavedData.jerrycanFuel
    : 0,
  activeHotbarSlot: 1,
  pumpNozzleState: 'holstered',
  pumpSessionLiters: 0,
  pumpSessionCost: 0,
  fuelInteractionPrompt: null,
  fuelNotice: null,
  harvesterCargo: bootSavedData ? bootSavedData.harvesterCargo : [],
  inHarvester: false,
  nearHarvester: false,
  inFuelZone: false,
  truckLevel: bootSavedData ? bootSavedData.truckLevel : 0,
  truckFuel: bootSavedData ? bootSavedData.truckFuel : 80,
  truckCargo: bootSavedData ? bootSavedData.truckCargo : [],
  inTruck: false,
  nearTruck: false,
  droneCount: bootSavedData ? bootSavedData.droneCount : 0,
  collectorDroneCount: bootSavedData ? bootSavedData.collectorDroneCount : 0,
  sawmillStyleLevel: bootSavedData ? bootSavedData.sawmillStyleLevel : 0,
  fuelStationStyleLevel: bootSavedData ? bootSavedData.fuelStationStyleLevel : 0,
  totalWoodGenerated: bootSavedData ? bootSavedData.totalWoodGenerated : 0,
  totalWoodSold: bootSavedData ? bootSavedData.totalWoodSold : 0,
  isVictoryReady: bootSavedData
    ? computeVictoryReady(
        bootSavedData.gameMode,
        bootForestCounts.felledCount,
        bootForestCounts.stumpsClearedCount,
        TOTAL_TREES,
        bootSavedData.totalWoodGenerated,
        bootSavedData.totalWoodSold
      )
    : false,
  endingCompleted: bootSavedData ? bootSavedData.endingCompleted : false,
  playerLocation: 'valley',
  peppinoDialogOpen: false,
  teleportFading: false,
  cabinSeatId: null,
  teaDrinkActive: false,
  binocularsActive: false,
  binocularsZoom: 3,
  cabinPrompt: null,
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
  showFps: false,
  npcDialogue: null,
  graphics: bootSavedData ? bootSavedData.graphics : DEFAULT_GRAPHICS,
  keybindings: loadKeybindings(),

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
      jerrycanFuel: data.jerrycanFuel,
      activeHotbarSlot: 1,
      pumpNozzleState: 'holstered',
      pumpSessionLiters: 0,
      pumpSessionCost: 0,
      fuelInteractionPrompt: null,
      fuelNotice: null,
      harvesterCargo: data.harvesterCargo,
      inHarvester: false,
      nearHarvester: false,
      inFuelZone: false,
      truckLevel: data.truckLevel,
      truckFuel: data.truckFuel,
      truckCargo: data.truckCargo,
      inTruck: false,
      nearTruck: false,
      droneCount: data.droneCount,
      collectorDroneCount: data.collectorDroneCount,
      sawmillStyleLevel: data.sawmillStyleLevel,
      fuelStationStyleLevel: data.fuelStationStyleLevel,
      totalWoodGenerated: data.totalWoodGenerated,
      totalWoodSold: data.totalWoodSold,
      isVictoryReady: computeVictoryReady(
        data.gameMode,
        felled,
        stumps,
        TOTAL_TREES,
        data.totalWoodGenerated,
        data.totalWoodSold
      ),
      endingCompleted: data.endingCompleted,
      playerLocation: 'valley',
      peppinoDialogOpen: false,
      teleportFading: false,
      cabinSeatId: null,
      teaDrinkActive: false,
      binocularsActive: false,
      binocularsZoom: 3,
      cabinPrompt: null,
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

    const creative = isCreativeTestActive(mode);
    set((s) => ({
      appScreen: 'playing',
      activeSlotId: slotId,
      slotName: cleanSlot,
      playerName: cleanPlayer,
      gameMode: creative ? 'creative' : mode === 'total' ? 'total' : 'classic',
      forestRevision: s.forestRevision + 1,
      money: creative ? CREATIVE_STARTING_MONEY : 0,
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
      jerrycanFuel: 0,
      activeHotbarSlot: 1,
      pumpNozzleState: 'holstered',
      pumpSessionLiters: 0,
      pumpSessionCost: 0,
      fuelInteractionPrompt: null,
      fuelNotice: null,
      harvesterCargo: [],
      inHarvester: false,
      nearHarvester: false,
      inFuelZone: false,
      truckLevel: 0,
      truckFuel: 80,
      truckCargo: [],
      inTruck: false,
      nearTruck: false,
      droneCount: 0,
      collectorDroneCount: 0,
      sawmillStyleLevel: 0,
      fuelStationStyleLevel: 0,
      totalWoodGenerated: 0,
      totalWoodSold: 0,
      isVictoryReady: false,
      endingCompleted: false,
      playerLocation: 'valley',
      peppinoDialogOpen: false,
      teleportFading: false,
      cabinSeatId: null,
      teaDrinkActive: false,
      binocularsActive: false,
      binocularsZoom: 3,
      cabinPrompt: null,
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
    audioEngine.updateFuelPourAudio(false, 'pump');
    set({
      appScreen: 'home',
      inHarvester: false,
      inTruck: false,
      playerLocation: 'valley',
      peppinoDialogOpen: false,
      teleportFading: false,
      cabinSeatId: null,
      teaDrinkActive: false,
      binocularsActive: false,
      cabinPrompt: null,
      pumpNozzleState: 'holstered',
      fuelInteractionPrompt: null,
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
      ...(open
        ? {
            upgradeModalOpen: false,
            legalModalOpen: false,
            peppinoDialogOpen: false,
            binocularsActive: false,
          }
        : {}),
    });
  },
  setUpgradeModalOpen: (open) => {
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({
      upgradeModalOpen: open,
      ...(open
        ? {
            settingsOpen: false,
            legalModalOpen: false,
            peppinoDialogOpen: false,
            binocularsActive: false,
          }
        : {}),
    });
  },
  setLegalModalOpen: (open) => {
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({
      legalModalOpen: open,
      ...(open
        ? {
            settingsOpen: false,
            upgradeModalOpen: false,
            peppinoDialogOpen: false,
            binocularsActive: false,
          }
        : {}),
    });
  },
  setPeppinoDialogOpen: (open) => {
    if (open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({
      peppinoDialogOpen: open,
      ...(open
        ? {
            settingsOpen: false,
            upgradeModalOpen: false,
            legalModalOpen: false,
            binocularsActive: false,
          }
        : {}),
    });
  },
  setCabinSeatId: (cabinSeatId) =>
    set({
      cabinSeatId,
      ...(cabinSeatId === null ? { teaDrinkActive: false } : { binocularsActive: false }),
    }),
  setTeaDrinkActive: (teaDrinkActive) => set({ teaDrinkActive }),
  setBinocularsActive: (binocularsActive) =>
    set({
      binocularsActive,
      ...(binocularsActive
        ? { cabinSeatId: null, teaDrinkActive: false, binocularsZoom: 3 }
        : {}),
    }),
  setBinocularsZoom: (zoom) =>
    set({ binocularsZoom: Math.max(2, Math.min(8, zoom)) }),
  setCabinPrompt: (cabinPrompt) => set({ cabinPrompt }),
  teleportToCabin: () => {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    audioEngine.updateHarvesterEngine(false, 0, false);
    audioEngine.updateChainsawAudio(false, false, false, false, 1);
    audioEngine.updateFuelPourAudio(false, 'pump');
    set({
      teleportFading: true,
      peppinoDialogOpen: false,
      settingsOpen: false,
      upgradeModalOpen: false,
      legalModalOpen: false,
      inHarvester: false,
      inTruck: false,
      pumpNozzleState: 'holstered',
      targetTree: null,
      fuelInteractionPrompt: null,
    });
    window.setTimeout(() => {
      worldSim.playerPos.set(CABIN_X - 1.2, CABIN_FLOOR_Y, CABIN_Z + 0.5);
      worldSim.playerYaw = 0; // Facing +Z (straight out the panoramic windows & terrace over the valley!)
      set({
        playerLocation: 'cabin',
        endingCompleted: true,
      });
      get().saveGame();
      window.setTimeout(() => {
        set({ teleportFading: false });
      }, 320);
    }, 360);
  },
  teleportToValley: () => {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    set({
      teleportFading: true,
      settingsOpen: false,
      upgradeModalOpen: false,
      legalModalOpen: false,
      peppinoDialogOpen: false,
    });
    window.setTimeout(() => {
      worldSim.playerPos.set(0, 0, 12);
      worldSim.playerYaw = Math.PI;
      set({
        playerLocation: 'valley',
        cabinSeatId: null,
        teaDrinkActive: false,
        binocularsActive: false,
        cabinPrompt: null,
      });
      window.setTimeout(() => {
        set({ teleportFading: false });
      }, 320);
    }, 360);
  },
  devForceVictoryReady: () => {
    const s = get();
    if (!isCreativeTestActive(s.gameMode)) return;
    audioEngine.playUpgradeChime();
    set({
      isVictoryReady: true,
      settingsOpen: false,
    });
  },
  setNearUpgradeKiosk: (nearUpgradeKiosk) => set({ nearUpgradeKiosk }),
  setNearHarvester: (nearHarvester) => set({ nearHarvester }),
  setInHarvester: (inHarvester) => {
    const now = performance.now();
    if (now - lastVehicleToggleMs < 220) return;
    lastVehicleToggleMs = now;
    if (inHarvester && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    const prevNozzle = get().pumpNozzleState;
    const autoDisconnect =
      inHarvester && (prevNozzle === 'held' || prevNozzle === 'inserted_harvester');
    if (autoDisconnect) {
      audioEngine.playNozzleClick();
      audioEngine.updateFuelPourAudio(false, 'pump');
    }
    set({
      inHarvester,
      ...(inHarvester
        ? {
            inTruck: false,
            targetTree: null,
            fuelInteractionPrompt: null,
            ...(autoDisconnect
              ? {
                  pumpNozzleState: 'holstered',
                  fuelNotice: {
                    text: 'Pistola scollegata in sicurezza prima di partire',
                    id: ++fuelNoticeCounter,
                  },
                }
              : {}),
          }
        : { inFuelZone: false }),
    });
  },
  setNearTruck: (nearTruck) => set({ nearTruck }),
  setInTruck: (inTruck) => {
    const now = performance.now();
    if (now - lastVehicleToggleMs < 220) return;
    lastVehicleToggleMs = now;
    if (inTruck && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    const prevNozzle = get().pumpNozzleState;
    const autoDisconnect = inTruck && (prevNozzle === 'held' || prevNozzle === 'inserted_truck');
    if (autoDisconnect) {
      audioEngine.playNozzleClick();
      audioEngine.updateFuelPourAudio(false, 'pump');
    }
    set({
      inTruck,
      ...(inTruck
        ? {
            inHarvester: false,
            targetTree: null,
            fuelInteractionPrompt: null,
            ...(autoDisconnect
              ? {
                  pumpNozzleState: 'holstered',
                  fuelNotice: {
                    text: 'Pistola scollegata in sicurezza prima di partire',
                    id: ++fuelNoticeCounter,
                  },
                }
              : {}),
          }
        : { inFuelZone: false }),
    });
  },
  setInFuelZone: (inFuelZone) => set({ inFuelZone }),
  setActiveHotbarSlot: (activeHotbarSlot) => set({ activeHotbarSlot }),
  setPumpNozzleState: (pumpNozzleState) => {
    const prev = get().pumpNozzleState;
    if (prev !== pumpNozzleState) {
      audioEngine.playNozzleClick();
    }
    set({
      pumpNozzleState,
      ...(pumpNozzleState === 'holstered'
        ? { pumpSessionLiters: 0, pumpSessionCost: 0 }
        : {}),
    });
  },
  setFuelInteractionPrompt: (fuelInteractionPrompt) => set({ fuelInteractionPrompt }),
  triggerFuelNotice: (text) =>
    set({ fuelNotice: { text, id: ++fuelNoticeCounter } }),
  resetPumpSession: () => set({ pumpSessionLiters: 0, pumpSessionCost: 0 }),
  pourJerrycanFuel: (target, liters) => {
    const s = get();
    if (s.jerrycans <= 0 || s.jerrycanFuel <= 0.01) return false;
    if (target === 'truck') {
      if (s.truckLevel <= 0) return false;
      const maxFuel = getTruckSpec(s.truckLevel).maxFuel;
      const needed = maxFuel - s.truckFuel;
      if (needed <= 0.05) return false;
      const toPour = Math.min(needed, liters, s.jerrycanFuel);
      const nextCanFuel = s.jerrycanFuel - toPour;
      const canEmptied = nextCanFuel <= 0.05;
      const nextCans = canEmptied ? Math.max(0, s.jerrycans - 1) : s.jerrycans;
      const reloadedFuel = canEmptied
        ? nextCans > 0
          ? JERRYCAN_FUEL_AMOUNT
          : 0
        : nextCanFuel;
      set({
        truckFuel: Math.min(maxFuel, s.truckFuel + toPour),
        jerrycans: nextCans,
        jerrycanFuel: reloadedFuel,
      });
      if (canEmptied) {
        audioEngine.playNozzleClick();
        scheduleActionSave(() => get().saveGame());
      }
      return true;
    }

    if (s.harvesterLevel <= 0) return false;
    const needed = HARVESTER_MAX_FUEL - s.harvesterFuel;
    if (needed <= 0.05) return false;
    const toPour = Math.min(needed, liters, s.jerrycanFuel);
    const nextCanFuel = s.jerrycanFuel - toPour;
    const canEmptied = nextCanFuel <= 0.05;
    const nextCans = canEmptied ? Math.max(0, s.jerrycans - 1) : s.jerrycans;
    const reloadedFuel = canEmptied
      ? nextCans > 0
        ? JERRYCAN_FUEL_AMOUNT
        : 0
      : nextCanFuel;
    set({
      harvesterFuel: Math.min(HARVESTER_MAX_FUEL, s.harvesterFuel + toPour),
      jerrycans: nextCans,
      jerrycanFuel: reloadedFuel,
    });
    if (canEmptied) {
      audioEngine.playNozzleClick();
      scheduleActionSave(() => get().saveGame());
    }
    return true;
  },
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
    const creative = isCreativeTestActive(s.gameMode);
    const cost = creative ? 0 : Math.ceil(toAdd * PUMP_COST_PER_LITER);
    if (!creative && s.money < cost) return false;
    set({
      money: creative ? s.money : s.money - cost,
      harvesterFuel: Math.min(HARVESTER_MAX_FUEL, s.harvesterFuel + toAdd),
      pumpSessionLiters: s.pumpSessionLiters + toAdd,
      pumpSessionCost: s.pumpSessionCost + cost,
    });
    scheduleActionSave(() => get().saveGame());
    return true;
  },
  consumeTruckFuel: (amount) => {
    if (amount <= 0) return;
    set((s) => ({
      truckFuel: Math.max(0, s.truckFuel - amount),
    }));
  },
  refuelTruckAtPump: (liters) => {
    const s = get();
    if (s.truckLevel <= 0) return false;
    const maxFuel = getTruckSpec(s.truckLevel).maxFuel;
    const needed = maxFuel - s.truckFuel;
    if (needed <= 0.05) return false;
    const toAdd = Math.min(needed, liters);
    const creative = isCreativeTestActive(s.gameMode);
    const cost = creative ? 0 : Math.ceil(toAdd * PUMP_COST_PER_LITER);
    if (!creative && s.money < cost) return false;
    set({
      money: creative ? s.money : s.money - cost,
      truckFuel: Math.min(maxFuel, s.truckFuel + toAdd),
      pumpSessionLiters: s.pumpSessionLiters + toAdd,
      pumpSessionCost: s.pumpSessionCost + cost,
    });
    scheduleActionSave(() => get().saveGame());
    return true;
  },
  buyJerrycan: () => {
    const s = get();
    const creative = isCreativeTestActive(s.gameMode);
    const hasVehicle = creative || s.harvesterLevel > 0 || s.truckLevel > 0;
    if (!hasVehicle || s.jerrycans >= MAX_JERRYCANS || (!creative && s.money < JERRYCAN_COST)) {
      return false;
    }
    audioEngine.playUpgradeChime();
    set({
      money: creative ? s.money : s.money - JERRYCAN_COST,
      jerrycans: s.jerrycans + 1,
      jerrycanFuel: s.jerrycans === 0 ? JERRYCAN_FUEL_AMOUNT : s.jerrycanFuel,
    });
    get().saveGame();
    return true;
  },
  useJerrycan: () => {
    const s = get();
    if (s.jerrycans <= 0 || s.jerrycanFuel <= 0.05) return false;
    const pourAmt = s.jerrycanFuel;
    const nextCans = Math.max(0, s.jerrycans - 1);
    const nextFuel = nextCans > 0 ? JERRYCAN_FUEL_AMOUNT : 0;

    if (s.inTruck && s.truckLevel > 0) {
      const maxFuel = getTruckSpec(s.truckLevel).maxFuel;
      if (s.truckFuel >= maxFuel - 0.5) return false;
      audioEngine.playLogOffload();
      set({
        jerrycans: nextCans,
        jerrycanFuel: nextFuel,
        truckFuel: Math.min(maxFuel, s.truckFuel + pourAmt),
      });
      get().saveGame();
      return true;
    }

    if (s.harvesterLevel > 0 && s.harvesterFuel < HARVESTER_MAX_FUEL - 0.5) {
      audioEngine.playLogOffload();
      set({
        jerrycans: nextCans,
        jerrycanFuel: nextFuel,
        harvesterFuel: Math.min(HARVESTER_MAX_FUEL, s.harvesterFuel + pourAmt),
      });
      get().saveGame();
      return true;
    }

    return false;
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
  addWoodGenerated: (count) => {
    if (!Number.isFinite(count) || count <= 0) return;
    set((state) => {
      const nextGen = state.totalWoodGenerated + Math.floor(count);
      return {
        totalWoodGenerated: nextGen,
        isVictoryReady: computeVictoryReady(
          state.gameMode,
          state.felledCount,
          state.stumpsClearedCount,
          state.totalTrees,
          nextGen,
          state.totalWoodSold
        ),
      };
    });
  },
  addWoodSold: (count) => {
    if (!Number.isFinite(count) || count <= 0) return;
    set((state) => {
      const nextSold = state.totalWoodSold + Math.floor(count);
      const nextGen = Math.max(state.totalWoodGenerated, nextSold);
      return {
        totalWoodGenerated: nextGen,
        totalWoodSold: nextSold,
        isVictoryReady: computeVictoryReady(
          state.gameMode,
          state.felledCount,
          state.stumpsClearedCount,
          state.totalTrees,
          nextGen,
          nextSold
        ),
      };
    });
    scheduleActionSave(() => get().saveGame());
  },
  incrementFelledCount: () => {
    set((state) => {
      const nextFelled = Math.min(state.totalTrees, state.felledCount + 1);
      return {
        felledCount: nextFelled,
        isVictoryReady: computeVictoryReady(
          state.gameMode,
          nextFelled,
          state.stumpsClearedCount,
          state.totalTrees,
          state.totalWoodGenerated,
          state.totalWoodSold
        ),
      };
    });
    scheduleActionSave(() => get().saveGame());
  },
  incrementStumpsClearedCount: () => {
    set((state) => {
      const nextStumps = Math.min(state.totalTrees, state.stumpsClearedCount + 1);
      return {
        stumpsClearedCount: nextStumps,
        isVictoryReady: computeVictoryReady(
          state.gameMode,
          state.felledCount,
          nextStumps,
          state.totalTrees,
          state.totalWoodGenerated,
          state.totalWoodSold
        ),
      };
    });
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
  loadCarriedLogsIntoTruck: () => {
    const state = get();
    if (state.truckLevel <= 0 || state.carriedLogs.length === 0) return [];
    const maxW = getTruckSpec(state.truckLevel).maxWeight;
    let curW = computeLogsWeight(state.truckCargo);
    const loaded: TreeSpecies[] = [];
    const remaining: TreeSpecies[] = [];

    for (let i = 0; i < state.carriedLogs.length; i++) {
      const sp = state.carriedLogs[i];
      const w = SPECIES_CONFIG[sp].logWeight;
      if (curW + w <= maxW) {
        curW += w;
        loaded.push(sp);
      } else {
        remaining.push(sp);
      }
    }

    if (loaded.length === 0) {
      audioEngine.playWarningBeep();
      return [];
    }

    audioEngine.playLogPickup();
    set({
      carriedLogs: remaining,
      truckCargo: [...state.truckCargo, ...loaded],
    });
    scheduleActionSave(() => get().saveGame());
    return loaded;
  },
  setKeybinding: (action, code) => {
    if (!code || code === 'Escape') return;
    set((s) => {
      const next: KeybindingsMap = { ...s.keybindings };
      const prevCode = next[action];
      // Swap if another action already uses this key to avoid conflicts
      for (const k of Object.keys(next) as KeyAction[]) {
        if (k !== action && next[k] === code) {
          next[k] = prevCode;
        }
      }
      next[action] = code;
      saveKeybindings(next);
      return { keybindings: next };
    });
  },
  resetKeybindings: () => {
    const fresh = { ...DEFAULT_KEYBINDINGS };
    saveKeybindings(fresh);
    set({ keybindings: fresh });
  },
  toggleShowFps: () => set((s) => ({ showFps: !s.showFps })),
  triggerNpcDialogue: (category) => {
    const now = Date.now();
    // Cooldown prevents spamming greetings, while purchase reactions always respond promptly
    if (category === 'greet' && now - lastNpcDialogueMs < 9000) return;
    if (category !== 'greet' && now - lastNpcDialogueMs < 1200) return;
    lastNpcDialogueMs = now;
    const pool = NPC_LINES[category];
    const text = pool[npcDialogueCounter % pool.length];
    npcDialogueCounter += 1;
    set({ npcDialogue: { text, id: npcDialogueCounter } });
  },
  buyUpgrade: (key) => {
    const s = get();
    const creative = isCreativeTestActive(s.gameMode);
    const rawCost = getNextUpgradeCost(key, {
      carryLevel: s.carryLevel,
      toolTier: s.unlockedToolTier,
      speedLevel: s.speedLevel,
      valueLevel: s.valueLevel,
      harvesterLevel: s.harvesterLevel,
      truckLevel: s.truckLevel,
      droneCount: s.droneCount,
      collectorDroneCount: s.collectorDroneCount,
      sawmillStyleLevel: s.sawmillStyleLevel,
      fuelStationStyleLevel: s.fuelStationStyleLevel,
    });
    if (rawCost === null) return false;
    if (key === 'fuelStationStyle' && !(creative || s.harvesterLevel > 0 || s.truckLevel > 0)) {
      return false;
    }
    const cost = creative ? 0 : rawCost;
    if (!creative && s.money < cost) return false;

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
      const nextLevel = s.truckLevel + 1;
      set({
        money: s.money - cost,
        truckLevel: nextLevel,
        truckFuel: getTruckSpec(nextLevel).maxFuel,
      });
    } else if (key === 'drone') {
      set({
        money: s.money - cost,
        droneCount: s.droneCount + 1,
      });
    } else if (key === 'collectorDrone') {
      set({
        money: s.money - cost,
        collectorDroneCount: s.collectorDroneCount + 1,
      });
    } else if (key === 'sawmillStyle') {
      set({
        money: s.money - cost,
        sawmillStyleLevel: s.sawmillStyleLevel + 1,
      });
    } else if (key === 'fuelStationStyle') {
      set({
        money: s.money - cost,
        fuelStationStyleLevel: s.fuelStationStyleLevel + 1,
      });
    }

    audioEngine.playUpgradeChime();
    get().triggerNpcDialogue(key === 'truck' || key === 'harvester' ? 'buyVehicle' : 'buy');
    get().saveGame();
    return true;
  },
  equipToolTier: (tier) => {
    const s = get();
    const creative = isCreativeTestActive(s.gameMode);
    if (creative && tier >= 1 && tier <= 5) {
      set({
        toolTier: tier,
        unlockedToolTier: Math.max(s.unlockedToolTier, tier),
        toolHeat: 0,
        toolOverheated: false,
      });
      get().saveGame();
      return;
    }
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
