import { TOTAL_TREES, TreeSpecies, TreeState, type ShadowQuality } from '../config/constants';
import {
  CARRY_CAPACITY_LEVELS,
  getHarvesterSpec,
  MAX_CARRY_LEVEL,
  MAX_DRONES,
  MAX_HARVESTER_LEVEL,
  MAX_SPEED_LEVEL,
  MAX_TOOL_TIER,
  MAX_VALUE_LEVEL,
} from '../config/upgrades';
import { getForestData } from './forestData';

export const SAVE_STORAGE_KEY = 'clear-the-forest-save-v2';
const LEGACY_SAVE_KEY_V1 = 'clear-the-forest-save-v1';
const IDB_NAME = 'clear-the-forest-db';
const IDB_STORE = 'saves';
const IDB_KEY = 'primary';
const MAX_IMPORT_BYTES = 128 * 1024; // 128 KB safety cap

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
  savedAt: number;
  money: number;
  carryLevel: number;
  toolTier: number;
  unlockedToolTier: number;
  speedLevel: number;
  valueLevel: number;
  harvesterLevel: number;
  droneCount: number;
  carriedLogs: TreeSpecies[];
  harvesterCargo: TreeSpecies[];
  audioVolume: number;
  audioMuted: boolean;
  graphics: SavedGraphics;
  /** Base64-encoded 1,250-byte bitmask for all 10,000 trees (1 = felled/stump) */
  felledBitmask: string;
}

export interface SaveWriteResult {
  ok: boolean;
  error?: string;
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

  const rawScale = typeof g.renderScale === 'number' && Number.isFinite(g.renderScale) ? g.renderScale : 1.0;
  const renderScale = (VALID_RENDER_SCALES as readonly number[]).includes(rawScale) ? rawScale : 1.0;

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

/**
 * Strictly validates & sanitizes any loaded or imported save object (v1 or v2).
 * Prevents NaN, negative values, out-of-range tiers, or corrupted payloads.
 */
export function validateAndSanitizeSave(raw: unknown): SavedGamePayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (obj.version !== 1 && obj.version !== 2) return null;

  const carryLevel = sanitizeInt(obj.carryLevel, 0, MAX_CARRY_LEVEL, 0);
  const unlockedToolTier = sanitizeInt(obj.unlockedToolTier, 1, MAX_TOOL_TIER, 1);
  const toolTier = sanitizeInt(obj.toolTier, 1, unlockedToolTier, unlockedToolTier);
  const speedLevel = sanitizeInt(obj.speedLevel, 0, MAX_SPEED_LEVEL, 0);
  const valueLevel = sanitizeInt(obj.valueLevel, 0, MAX_VALUE_LEVEL, 0);
  const harvesterLevel = sanitizeInt(obj.harvesterLevel, 0, MAX_HARVESTER_LEVEL, 0);
  const droneCount = sanitizeInt(obj.droneCount, 0, MAX_DRONES, 0);
  const money = sanitizeInt(obj.money, 0, 999_999_999, 0);

  const shoulderCap = CARRY_CAPACITY_LEVELS[carryLevel];
  const harvesterCap = harvesterLevel > 0 ? getHarvesterSpec(harvesterLevel).cargoCapacity : 0;

  return {
    version: 2,
    savedAt: sanitizeInt(obj.savedAt, 0, Date.now() + 86_400_000, Date.now()),
    money,
    carryLevel,
    toolTier,
    unlockedToolTier,
    speedLevel,
    valueLevel,
    harvesterLevel,
    droneCount,
    carriedLogs: sanitizeLogArray(obj.carriedLogs, shoulderCap),
    harvesterCargo: sanitizeLogArray(obj.harvesterCargo, harvesterCap),
    audioVolume: sanitizeFloat(obj.audioVolume, 0, 1, 0.65),
    audioMuted: typeof obj.audioMuted === 'boolean' ? obj.audioMuted : false,
    graphics: sanitizeGraphics(obj.graphics),
    felledBitmask: sanitizeBitmask(obj.felledBitmask),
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

export function applyFelledBitmaskToForest(base64: string): number {
  const forest = getForestData();
  let felledCount = 0;
  if (!base64) return 0;

  try {
    const binary = atob(base64);
    const len = Math.min(binary.length, Math.ceil(TOTAL_TREES / 8));
    for (let b = 0; b < len; b++) {
      const byte = binary.charCodeAt(b);
      if (byte === 0) continue;
      for (let bit = 0; bit < 8; bit++) {
        if ((byte & (1 << bit)) !== 0) {
          const idx = (b << 3) + bit;
          if (idx < forest.count) {
            forest.state[idx] = TreeState.Stump;
            forest.hp[idx] = 0;
            felledCount++;
          }
        }
      }
    }
  } catch {
    return 0;
  }
  return felledCount;
}

// =============================================================================
// IndexedDB Redundant Mirror (graceful fallback if unavailable)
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

async function mirrorSaveToIndexedDB(payload: SavedGamePayload): Promise<void> {
  const db = await openSaveDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(payload, IDB_KEY);
  } catch {
    // Silent fallback
  } finally {
    db.close();
  }
}

async function clearIndexedDBSave(): Promise<void> {
  const db = await openSaveDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(IDB_KEY);
  } catch {
    // Silent fallback
  } finally {
    db.close();
  }
}

export async function readBackupFromIndexedDB(): Promise<SavedGamePayload | null> {
  const db = await openSaveDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(validateAndSanitizeSave(req.result));
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

// =============================================================================
// Primary Save / Load / Export / Import API
// =============================================================================
export function writeSaveToStorage(
  partial: Omit<SavedGamePayload, 'version' | 'savedAt' | 'felledBitmask'>
): SaveWriteResult {
  const full: SavedGamePayload = {
    version: 2,
    savedAt: Date.now(),
    ...partial,
    felledBitmask: encodeFelledBitmask(),
  };

  // Async mirror to IndexedDB for resilience
  void mirrorSaveToIndexedDB(full);

  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(full));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22);
    return {
      ok: false,
      error: isQuota
        ? 'Spazio di archiviazione locale esaurito (QuotaExceededError). Usa Esporta JSON per il backup.'
        : 'Storage locale non disponibile (es. navigazione privata). I progressi potrebbero non persistere.',
    };
  }
}

export function readSaveFromStorage(): SavedGamePayload | null {
  try {
    const rawV2 = localStorage.getItem(SAVE_STORAGE_KEY);
    if (rawV2) {
      const valid = validateAndSanitizeSave(JSON.parse(rawV2));
      if (valid) return valid;
    }
    const rawV1 = localStorage.getItem(LEGACY_SAVE_KEY_V1);
    if (rawV1) {
      const valid = validateAndSanitizeSave(JSON.parse(rawV1));
      if (valid) return valid;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSaveFromStorage(): void {
  try {
    localStorage.removeItem(SAVE_STORAGE_KEY);
    localStorage.removeItem(LEGACY_SAVE_KEY_V1);
  } catch {
    // Ignore storage error
  }
  void clearIndexedDBSave();
}

export function exportSaveAsJson(
  partial: Omit<SavedGamePayload, 'version' | 'savedAt' | 'felledBitmask'>
): void {
  const full: SavedGamePayload = {
    version: 2,
    savedAt: Date.now(),
    ...partial,
    felledBitmask: encodeFelledBitmask(),
  };
  const blob = new Blob([JSON.stringify(full, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clear-the-forest-save-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importSaveFromJsonText(
  jsonText: string
): { ok: true; payload: SavedGamePayload } | { ok: false; error: string } {
  if (jsonText.length > MAX_IMPORT_BYTES) {
    return { ok: false, error: 'File di salvataggio troppo grande o non valido.' };
  }
  try {
    const parsed: unknown = JSON.parse(jsonText);
    const sanitized = validateAndSanitizeSave(parsed);
    if (!sanitized) {
      return { ok: false, error: 'Formato salvataggio non riconosciuto o file corrotto.' };
    }
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(sanitized));
    void mirrorSaveToIndexedDB(sanitized);
    return { ok: true, payload: sanitized };
  } catch {
    return { ok: false, error: 'Impossibile leggere il file JSON selezionato.' };
  }
}
