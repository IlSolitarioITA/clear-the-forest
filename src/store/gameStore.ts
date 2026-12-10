import { create } from 'zustand';
import {
  INITIAL_SHOULDER_CAPACITY,
  TOTAL_TREES,
  TreeSpecies,
  type CameraMode,
  type ShadowQuality,
} from '../config/constants';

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
  shoulderCapacity: number;
  felledCount: number;
  totalTrees: number;
  fps: number;
  settingsOpen: boolean;
  cameraMode: CameraMode;
  pointerLocked: boolean;
  targetTree: TargetTreeInfo | null;
  lastEarned: { amount: number; id: number } | null;
  graphics: GraphicsSettings;

  setSettingsOpen: (open: boolean) => void;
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
}

let earnCounter = 0;

export const useGameStore = create<GameState>((set, get) => ({
  money: 0,
  carriedLogs: [],
  shoulderCapacity: INITIAL_SHOULDER_CAPACITY,
  felledCount: 0,
  totalTrees: TOTAL_TREES,
  fps: 60,
  settingsOpen: false,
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

  setSettingsOpen: (open) => set({ settingsOpen: open }),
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
}));
