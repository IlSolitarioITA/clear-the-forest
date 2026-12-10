import {
  HARVESTER_MAX_FUEL,
  JERRYCAN_FUEL_AMOUNT,
  MAX_JERRYCANS,
  TOTAL_TREES,
  TreeSpecies,
  TreeState,
  type GameMode,
  type ShadowQuality,
} from '../config/constants';
import { ENABLE_CREATIVE_TEST_MODE } from '../config/devFlags';
import {
  CARRY_CAPACITY_LEVELS,
  getHarvesterSpec,
  getTruckSpec,
  MAX_CARRY_LEVEL,
  MAX_COLLECTOR_DRONES,
  MAX_DRONES,
  MAX_FUEL_STATION_STYLE_LEVEL,
  MAX_HARVESTER_LEVEL,
  MAX_SAWMILL_STYLE_LEVEL,
  MAX_SPEED_LEVEL,
  MAX_TOOL_TIER,
  MAX_TRUCK_LEVEL,
  MAX_VALUE_LEVEL,
} from '../config/upgrades';
import { getForestData } from './forestData';

export const SAVE_SLOT_COUNT = 3;
const SLOT_KEY_PREFIX = 'clear-the-forest-slot-';
const SESSION_ACTIVE_SLOT_KEY = 'clear-the-forest-active-slot';
const LEGACY_SAVE_KEY_V2 = 'clear-the-forest-save-v2';
const LEGACY_SAVE_KEY_V1 = 'clear-the-forest-save-v1';
const IDB_NAME = 'clear-the-forest-db';
const IDB_STORE = 'saves';
const MAX_IMPORT_BYTES = 128 * 1024;

const VALID_SHADOWS: readonly ShadowQuality[] = ['off', 'medium', 'high', 'ultra'];
const VALID_RENDER_SCALES = [0.75, 1.0, 1.25, 1.5] as const;

export interface SavedGraphics {
  renderScale: number;
  shadowQuality: ShadowQuality;
  aoEnabled: boolean;
  fogDistance: number;
}

export interface SavedGamePayload {
  version: 2;
  slotName: string;
  playerName: string;
  gameMode: GameMode;
  savedAt: number;
  felledCount: number;
  stumpsClearedCount: number;
  money: number;
  carryLevel: number;
  toolTier: number;
  unlockedToolTier: number;
  speedLevel: number;
  valueLevel: number;
  harvesterLevel: number;
  harvesterFuel: number;
  jerrycans: number;
  jerrycanFuel: number;
  truckLevel: number;
  truckFuel: number;
  droneCount: number;
  collectorDroneCount: number;
  sawmillStyleLevel: number;
  fuelStationStyleLevel: number;
  totalWoodGenerated: number;
  totalWoodSold: number;
  endingCompleted: boolean;
  carriedLogs: TreeSpecies[];
  harvesterCargo: TreeSpecies[];
  truckCargo: TreeSpecies[];
  audioVolume: number;
  audioMuted: boolean;
  graphics: SavedGraphics;
  felledBitmask: string;
  clearedBitmask: string;
}

export interface SaveSlotSummary {
  slotId: number;
  empty: boolean;
  slotName: string;
  playerName: string;
  gameMode: GameMode;
  savedAt: number;
  felledCount: number;
  stumpsClearedCount: number;
  money: number;
  unlockedToolTier: number;
  harvesterLevel: number;
  harvesterFuel: number;
  jerrycans: number;
  truckLevel: number;
  truckFuel: number;
  droneCount: number;
}

export interface SaveWriteResult {
  ok: boolean;
  error?: string;
}

function slotKey(slotId: number): string {
  const safe = Math.max(0, Math.min(SAVE_SLOT_COUNT - 1, Math.floor(slotId)));
  return `${SLOT_KEY_PREFIX}${safe}`;
}

function sanitizeInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

function sanitizeFloat(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function sanitizeLogArray(val: unknown, maxLen: number): TreeSpecies[] {
  if (!Array.isArray(val)) return [];
  const out: TreeSpecies[] = [];
  const limit = Math.min(val.length, maxLen);
  for (let i = 0; i < limit; i++) {
    const v = val[i];
    if (v === TreeSpecies.Pine || v === TreeSpecies.Oak || v === TreeSpecies.Redwood) {
      out.push(v);
    }
  }
  return out;
}

function sanitizeGraphics(val: unknown): SavedGraphics {
  const defaults: SavedGraphics = {
    renderScale: 1.0,
    shadowQuality: 'high',
    aoEnabled: true,
    fogDistance: 360,
  };
  if (!val || typeof val !== 'object') return defaults;
  const g = val as Record<string, unknown>;

  const rawScale =
    typeof g.renderScale === 'number' && Number.isFinite(g.renderScale) ? g.renderScale : 1.0;
  const renderScale = (VALID_RENDER_SCALES as readonly number[]).includes(rawScale)
    ? rawScale
    : 1.0;

  const shadowQuality =
    typeof g.shadowQuality === 'string' &&
    (VALID_SHADOWS as readonly string[]).includes(g.shadowQuality)
      ? (g.shadowQuality as ShadowQuality)
      : 'high';

  const aoEnabled = typeof g.aoEnabled === 'boolean' ? g.aoEnabled : true;
  const fogDistance = sanitizeInt(g.fogDistance, 180, 520, 360);

  return { renderScale, shadowQuality, aoEnabled, fogDistance };
}

function sanitizeBitmask(val: unknown): string {
  if (typeof val !== 'string' || val.length === 0 || val.length > 4096) return '';
  try {
    const binary = atob(val);
    const maxBytes = Math.ceil(TOTAL_TREES / 8);
    if (binary.length > maxBytes) return '';
    return val;
  } catch {
    return '';
  }
}

function countBitsInBitmask(base64: string): number {
  if (!base64) return 0;
  try {
    const binary = atob(base64);
    let total = 0;
    const maxBytes = Math.min(binary.length, Math.ceil(TOTAL_TREES / 8));
    for (let b = 0; b < maxBytes; b++) {
      let byte = binary.charCodeAt(b);
      while (byte !== 0) {
        total += byte & 1;
        byte >>>= 1;
      }
    }
    return Math.min(TOTAL_TREES, total);
  } catch {
    return 0;
  }
}

export function validateAndSanitizeSave(raw: unknown, fallbackSlotId = 0): SavedGamePayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (obj.version !== 1 && obj.version !== 2) return null;

  const carryLevel = sanitizeInt(obj.carryLevel, 0, MAX_CARRY_LEVEL, 0);
  const unlockedToolTier = sanitizeInt(obj.unlockedToolTier, 1, MAX_TOOL_TIER, 1);
  const toolTier = sanitizeInt(obj.toolTier, 1, unlockedToolTier, unlockedToolTier);
  const speedLevel = sanitizeInt(obj.speedLevel, 0, MAX_SPEED_LEVEL, 0);
  const valueLevel = sanitizeInt(obj.valueLevel, 0, MAX_VALUE_LEVEL, 0);
  const harvesterLevel = sanitizeInt(obj.harvesterLevel, 0, MAX_HARVESTER_LEVEL, 0);
  const harvesterFuel = sanitizeFloat(obj.harvesterFuel, 0, HARVESTER_MAX_FUEL, HARVESTER_MAX_FUEL);
  const jerrycans = sanitizeInt(obj.jerrycans, 0, MAX_JERRYCANS, 0);
  const jerrycanFuel =
    jerrycans > 0
      ? sanitizeFloat(obj.jerrycanFuel, 0.5, JERRYCAN_FUEL_AMOUNT, JERRYCAN_FUEL_AMOUNT)
      : 0;
  const truckLevel = sanitizeInt(obj.truckLevel, 0, MAX_TRUCK_LEVEL, 0);
  const truckMaxFuel = truckLevel > 0 ? getTruckSpec(truckLevel).maxFuel : 80;
  const truckFuel = sanitizeFloat(obj.truckFuel, 0, truckMaxFuel, truckMaxFuel);
  const droneCount = sanitizeInt(obj.droneCount, 0, MAX_DRONES, 0);
  const collectorDroneCount = sanitizeInt(obj.collectorDroneCount, 0, MAX_COLLECTOR_DRONES, 0);
  const sawmillStyleLevel = sanitizeInt(obj.sawmillStyleLevel, 0, MAX_SAWMILL_STYLE_LEVEL, 0);
  const fuelStationStyleLevel = sanitizeInt(
    obj.fuelStationStyleLevel,
    0,
    MAX_FUEL_STATION_STYLE_LEVEL,
    0
  );
  const totalWoodGenerated = sanitizeInt(obj.totalWoodGenerated, 0, 10_000_000, 0);
  const totalWoodSold = sanitizeInt(obj.totalWoodSold, 0, 10_000_000, 0);
  const endingCompleted = typeof obj.endingCompleted === 'boolean' ? obj.endingCompleted : false;
  const money = sanitizeInt(obj.money, 0, 999_999_999, 0);
  const felledBitmask = sanitizeBitmask(obj.felledBitmask);
  const clearedBitmask = sanitizeBitmask(obj.clearedBitmask);
  const bitCount = countBitsInBitmask(felledBitmask);
  const clearedBitCount = countBitsInBitmask(clearedBitmask);
  const felledCount = Math.max(bitCount, sanitizeInt(obj.felledCount, 0, TOTAL_TREES, bitCount));
  const stumpsClearedCount = Math.max(
    clearedBitCount,
    sanitizeInt(obj.stumpsClearedCount, 0, felledCount, clearedBitCount)
  );
  const gameMode: GameMode =
    obj.gameMode === 'total'
      ? 'total'
      : obj.gameMode === 'creative' && ENABLE_CREATIVE_TEST_MODE
        ? 'creative'
        : 'classic';

  const shoulderCap = CARRY_CAPACITY_LEVELS[carryLevel];
  const harvesterCap = harvesterLevel > 0 ? getHarvesterSpec(harvesterLevel).cargoCapacity : 0;

  const rawName = typeof obj.slotName === 'string' ? obj.slotName.trim().slice(0, 32) : '';
  const slotName = rawName.length > 0 ? rawName : `Foresta #${fallbackSlotId + 1}`;
  const rawPlayer = typeof obj.playerName === 'string' ? obj.playerName.trim().slice(0, 24) : '';
  const playerName = rawPlayer.length > 0 ? rawPlayer : 'Boscaiolo';

  return {
    version: 2,
    slotName,
    playerName,
    gameMode,
    savedAt: sanitizeInt(obj.savedAt, 0, Date.now() + 86_400_000, Date.now()),
    felledCount,
    stumpsClearedCount,
    money,
    carryLevel,
    toolTier,
    unlockedToolTier,
    speedLevel,
    valueLevel,
    harvesterLevel,
    harvesterFuel,
    jerrycans,
    jerrycanFuel,
    truckLevel,
    truckFuel,
    droneCount,
    collectorDroneCount,
    sawmillStyleLevel,
    fuelStationStyleLevel,
    totalWoodGenerated,
    totalWoodSold,
    endingCompleted,
    carriedLogs: sanitizeLogArray(obj.carriedLogs, shoulderCap),
    harvesterCargo: sanitizeLogArray(obj.harvesterCargo, harvesterCap),
    truckCargo: sanitizeLogArray(obj.truckCargo, truckLevel > 0 ? 180 : 0),
    audioVolume: sanitizeFloat(obj.audioVolume, 0, 1, 0.65),
    audioMuted: typeof obj.audioMuted === 'boolean' ? obj.audioMuted : false,
    graphics: sanitizeGraphics(obj.graphics),
    felledBitmask,
    clearedBitmask,
  };
}

export function encodeFelledBitmask(): string {
  const forest = getForestData();
  const byteLen = Math.ceil(TOTAL_TREES / 8);
  const bytes = new Uint8Array(byteLen);

  for (let i = 0; i < forest.count; i++) {
    if (forest.state[i] !== TreeState.Alive) {
      bytes[i >> 3] |= 1 << (i & 7);
    }
  }

  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function encodeClearedBitmask(): string {
  const forest = getForestData();
  const byteLen = Math.ceil(TOTAL_TREES / 8);
  const bytes = new Uint8Array(byteLen);

  for (let i = 0; i < forest.count; i++) {
    if (forest.state[i] === TreeState.Cleared) {
      bytes[i >> 3] |= 1 << (i & 7);
    }
  }

  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Resets all 10,000 trees to Alive and applies saved felled + cleared bitmasks cleanly.
 */
export function applyForestBitmasks(
  felledBase64: string,
  clearedBase64 = ''
): { felledCount: number; stumpsClearedCount: number } {
  const forest = getForestData();
  for (let i = 0; i < forest.count; i++) {
    forest.state[i] = TreeState.Alive;
    forest.hp[i] = forest.maxHp[i];
  }

  let felledCount = 0;
  let stumpsClearedCount = 0;

  if (felledBase64) {
    try {
      const binary = atob(felledBase64);
      const len = Math.min(binary.length, Math.ceil(TOTAL_TREES / 8));
      for (let b = 0; b < len; b++) {
        const byte = binary.charCodeAt(b);
        if (byte === 0) continue;
        for (let bit = 0; bit < 8; bit++) {
          if ((byte & (1 << bit)) !== 0) {
            const idx = (b << 3) + bit;
            if (idx < forest.count) {
              forest.state[idx] = TreeState.Stump;
              // Stump keeps full maxHp for Total Clearing mode
              forest.hp[idx] = forest.maxHp[idx];
              felledCount++;
            }
          }
        }
      }
    } catch {
      // ignore corrupted bitmask
    }
  }

  if (clearedBase64) {
    try {
      const binary = atob(clearedBase64);
      const len = Math.min(binary.length, Math.ceil(TOTAL_TREES / 8));
      for (let b = 0; b < len; b++) {
        const byte = binary.charCodeAt(b);
        if (byte === 0) continue;
        for (let bit = 0; bit < 8; bit++) {
          if ((byte & (1 << bit)) !== 0) {
            const idx = (b << 3) + bit;
            if (idx < forest.count) {
              if (forest.state[idx] === TreeState.Alive) felledCount++;
              forest.state[idx] = TreeState.Cleared;
              forest.hp[idx] = 0;
              stumpsClearedCount++;
            }
          }
        }
      }
    } catch {
      // ignore corrupted bitmask
    }
  }

  return { felledCount, stumpsClearedCount };
}

// =============================================================================
// IndexedDB Redundant Mirror
// =============================================================================
function openSaveDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function mirrorSlotToIndexedDB(slotId: number, payload: SavedGamePayload): Promise<void> {
  const db = await openSaveDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(payload, slotKey(slotId));
  } catch {
    // Silent fallback
  } finally {
    db.close();
  }
}

async function clearSlotFromIndexedDB(slotId: number): Promise<void> {
  const db = await openSaveDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(slotKey(slotId));
  } catch {
    // Silent fallback
  } finally {
    db.close();
  }
}

/**
 * One-time migration from legacy single-slot saves (v1/v2) into Slot 0.
 */
export function migrateLegacySaveIfNeeded(): void {
  try {
    if (localStorage.getItem(slotKey(0))) return;
    const raw =
      localStorage.getItem(LEGACY_SAVE_KEY_V2) ?? localStorage.getItem(LEGACY_SAVE_KEY_V1);
    if (!raw) return;
    const valid = validateAndSanitizeSave(JSON.parse(raw), 0);
    if (valid) {
      localStorage.setItem(slotKey(0), JSON.stringify(valid));
      void mirrorSlotToIndexedDB(0, valid);
    }
  } catch {
    // Ignore
  }
}

export function readSlotFromStorage(slotId: number): SavedGamePayload | null {
  try {
    const raw = localStorage.getItem(slotKey(slotId));
    if (!raw) return null;
    return validateAndSanitizeSave(JSON.parse(raw), slotId);
  } catch {
    return null;
  }
}

export function listSaveSlots(): SaveSlotSummary[] {
  migrateLegacySaveIfNeeded();
  const list: SaveSlotSummary[] = [];
  for (let i = 0; i < SAVE_SLOT_COUNT; i++) {
    const data = readSlotFromStorage(i);
    if (!data) {
      list.push({
        slotId: i,
        empty: true,
        slotName: `Slot ${i + 1} (Vuoto)`,
        playerName: 'Boscaiolo',
        gameMode: 'classic',
        savedAt: 0,
        felledCount: 0,
        stumpsClearedCount: 0,
        money: 0,
        unlockedToolTier: 1,
        harvesterLevel: 0,
        harvesterFuel: HARVESTER_MAX_FUEL,
        jerrycans: 0,
        truckLevel: 0,
        truckFuel: 80,
        droneCount: 0,
      });
    } else {
      list.push({
        slotId: i,
        empty: false,
        slotName: data.slotName,
        playerName: data.playerName,
        gameMode: data.gameMode,
        savedAt: data.savedAt,
        felledCount: data.felledCount,
        stumpsClearedCount: data.stumpsClearedCount,
        money: data.money,
        unlockedToolTier: data.unlockedToolTier,
        harvesterLevel: data.harvesterLevel,
        harvesterFuel: data.harvesterFuel,
        jerrycans: data.jerrycans,
        truckLevel: data.truckLevel,
        truckFuel: data.truckFuel,
        droneCount: data.droneCount,
      });
    }
  }
  return list;
}

export function writeSlotToStorage(
  slotId: number,
  partial: Omit<
    SavedGamePayload,
    'version' | 'savedAt' | 'felledBitmask' | 'clearedBitmask' | 'slotName' | 'playerName'
  > & {
    slotName?: string;
    playerName?: string;
  }
): SaveWriteResult {
  const full: SavedGamePayload = {
    version: 2,
    slotName: partial.slotName ?? `Foresta #${slotId + 1}`,
    playerName: partial.playerName ?? 'Boscaiolo',
    gameMode: partial.gameMode,
    savedAt: Date.now(),
    felledCount: partial.felledCount,
    stumpsClearedCount: partial.stumpsClearedCount,
    money: partial.money,
    carryLevel: partial.carryLevel,
    toolTier: partial.toolTier,
    unlockedToolTier: partial.unlockedToolTier,
    speedLevel: partial.speedLevel,
    valueLevel: partial.valueLevel,
    harvesterLevel: partial.harvesterLevel,
    harvesterFuel: partial.harvesterFuel,
    jerrycans: partial.jerrycans,
    jerrycanFuel: partial.jerrycanFuel,
    truckLevel: partial.truckLevel,
    truckFuel: partial.truckFuel,
    droneCount: partial.droneCount,
    collectorDroneCount: partial.collectorDroneCount,
    sawmillStyleLevel: partial.sawmillStyleLevel,
    fuelStationStyleLevel: partial.fuelStationStyleLevel,
    totalWoodGenerated: partial.totalWoodGenerated,
    totalWoodSold: partial.totalWoodSold,
    endingCompleted: partial.endingCompleted,
    carriedLogs: partial.carriedLogs,
    harvesterCargo: partial.harvesterCargo,
    truckCargo: partial.truckCargo,
    audioVolume: partial.audioVolume,
    audioMuted: partial.audioMuted,
    graphics: partial.graphics,
    felledBitmask: encodeFelledBitmask(),
    clearedBitmask: encodeClearedBitmask(),
  };

  void mirrorSlotToIndexedDB(slotId, full);

  try {
    localStorage.setItem(slotKey(slotId), JSON.stringify(full));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22);
    return {
      ok: false,
      error: isQuota
        ? 'Spazio di archiviazione locale esaurito (QuotaExceededError). Usa Esporta JSON.'
        : 'Storage locale non disponibile (es. navigazione privata).',
    };
  }
}

export function getSessionActiveSlot(): number | null {
  try {
    const raw = sessionStorage.getItem(SESSION_ACTIVE_SLOT_KEY);
    if (raw === null) return null;
    const id = Number.parseInt(raw, 10);
    if (!Number.isInteger(id) || id < 0 || id >= SAVE_SLOT_COUNT) return null;
    return id;
  } catch {
    return null;
  }
}

export function setSessionActiveSlot(slotId: number | null): void {
  try {
    if (slotId === null) {
      sessionStorage.removeItem(SESSION_ACTIVE_SLOT_KEY);
    } else {
      sessionStorage.setItem(SESSION_ACTIVE_SLOT_KEY, String(slotId));
    }
  } catch {
    // Ignore storage error
  }
}

export function deleteSlotFromStorage(slotId: number): void {
  try {
    localStorage.removeItem(slotKey(slotId));
    if (slotId === 0) {
      localStorage.removeItem(LEGACY_SAVE_KEY_V2);
      localStorage.removeItem(LEGACY_SAVE_KEY_V1);
    }
  } catch {
    // Ignore
  }
  void clearSlotFromIndexedDB(slotId);
}

export function exportSlotPayloadAsJson(slotId: number, payload: SavedGamePayload): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clear-the-forest-slot${slotId + 1}-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importJsonIntoSlot(
  slotId: number,
  jsonText: string
): { ok: true; payload: SavedGamePayload } | { ok: false; error: string } {
  if (jsonText.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'File di salvataggio troppo grande o non valido.' };
  }
  try {
    const parsed: unknown = JSON.parse(jsonText);
    const sanitized = validateAndSanitizeSave(parsed, slotId);
    if (!sanitized) {
      return { ok: false, error: 'Formato salvataggio non riconosciuto o file corrotto.' };
    }
    localStorage.setItem(slotKey(slotId), JSON.stringify(sanitized));
    void mirrorSlotToIndexedDB(slotId, sanitized);
    return { ok: true, payload: sanitized };
  } catch {
    return { ok: false, error: 'Impossibile leggere il file JSON selezionato.' };
  }
}
