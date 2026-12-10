export type KeyAction =
  | 'moveForward'
  | 'moveBack'
  | 'moveLeft'
  | 'moveRight'
  | 'sprint'
  | 'jump'
  | 'cameraToggle'
  | 'vehicleToggle'
  | 'loadTruck'
  | 'interact'
  | 'hotbarTool'
  | 'hotbarJerrycan'
  | 'upgrade'
  | 'minimap'
  | 'mute';

export type KeybindingsMap = Record<KeyAction, string>;

export const DEFAULT_KEYBINDINGS: KeybindingsMap = {
  moveForward: 'KeyW',
  moveBack: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space',
  cameraToggle: 'KeyV',
  vehicleToggle: 'KeyF',
  loadTruck: 'KeyG',
  interact: 'KeyE',
  hotbarTool: 'Digit1',
  hotbarJerrycan: 'Digit2',
  upgrade: 'KeyU',
  minimap: 'KeyM',
  mute: 'KeyN',
};

export interface KeyActionMeta {
  action: KeyAction;
  label: string;
  desc: string;
}

export const KEY_ACTION_LIST: readonly KeyActionMeta[] = [
  { action: 'moveForward', label: 'Avanti', desc: 'Cammina o accelera il veicolo' },
  { action: 'moveBack', label: 'Indietro', desc: 'Arretra o retromarcia veicolo' },
  { action: 'moveLeft', label: 'Sinistra', desc: 'Muovi o sterza a sinistra' },
  { action: 'moveRight', label: 'Destra', desc: 'Muovi o sterza a destra' },
  { action: 'sprint', label: 'Corsa / Turbo', desc: 'Scatto a piedi o turbo veicolo' },
  { action: 'jump', label: 'Salto', desc: 'Salta a piedi' },
  { action: 'vehicleToggle', label: 'Entra / Esci Veicolo', desc: 'Sali o scendi da Camion e Harvester' },
  { action: 'loadTruck', label: 'Carica Legna / Tanica', desc: 'Carica tronchi sul Camion (a piedi) o usa Tanica (in mezzo)' },
  { action: 'interact', label: 'Interagisci / Pompa', desc: 'Prendi/inserisci pistola pompa, chiosco o raccogli tronchi' },
  { action: 'hotbarTool', label: 'Hotbar [1] Attrezzo', desc: 'Equipaggia Ascia o Motosega' },
  { action: 'hotbarJerrycan', label: 'Hotbar [2] Tanica', desc: 'Impugna la Tanica di Benzina' },
  { action: 'cameraToggle', label: 'Cambia Visuale', desc: 'Passa tra 3ª e 1ª Persona' },
  { action: 'upgrade', label: 'Officina Upgrade', desc: 'Apri o chiudi lo Showroom Potenziamenti' },
  { action: 'minimap', label: 'Espandi Minimappa', desc: 'Ingrandisci o riduci la mappa 500×500m' },
  { action: 'mute', label: 'Audio Muto', desc: 'Attiva o disattiva rapidamente tutti i suoni' },
];

const KEYBINDINGS_STORAGE_KEY = 'clear-the-forest-keybindings-v1';

export function loadKeybindings(): KeybindingsMap {
  if (typeof window === 'undefined') return { ...DEFAULT_KEYBINDINGS };
  try {
    const raw = localStorage.getItem(KEYBINDINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEYBINDINGS };
    const parsed = JSON.parse(raw) as Partial<Record<KeyAction, unknown>>;
    const merged: KeybindingsMap = { ...DEFAULT_KEYBINDINGS };
    for (const meta of KEY_ACTION_LIST) {
      const v = parsed[meta.action];
      if (typeof v === 'string' && v.length > 0 && v.length <= 24) {
        merged[meta.action] = v;
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_KEYBINDINGS };
  }
}

export function saveKeybindings(map: KeybindingsMap): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(KEYBINDINGS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors in private browsing
  }
}

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  if (code === 'AltLeft' || code === 'AltRight') return 'Alt';
  if (code === 'Space') return 'Spazio';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  if (code === 'Tab') return 'Tab';
  return code;
}

/** Matches either Left or Right modifier when Shift/Ctrl/Alt is bound */
export function isKeyCodeMatch(pressedCode: string, boundCode: string): boolean {
  if (pressedCode === boundCode) return true;
  if (
    (boundCode === 'ShiftLeft' || boundCode === 'ShiftRight') &&
    (pressedCode === 'ShiftLeft' || pressedCode === 'ShiftRight')
  ) {
    return true;
  }
  if (
    (boundCode === 'ControlLeft' || boundCode === 'ControlRight') &&
    (pressedCode === 'ControlLeft' || pressedCode === 'ControlRight')
  ) {
    return true;
  }
  return false;
}

export function isActionHeld(keys: Set<string>, boundCode: string): boolean {
  if (keys.has(boundCode)) return true;
  if (boundCode === 'ShiftLeft' || boundCode === 'ShiftRight') {
    return keys.has('ShiftLeft') || keys.has('ShiftRight');
  }
  if (boundCode === 'ControlLeft' || boundCode === 'ControlRight') {
    return keys.has('ControlLeft') || keys.has('ControlRight');
  }
  return false;
}
