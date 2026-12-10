import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Axe,
  Backpack,
  Bot,
  Coins,
  Flame,
  Fuel,
  Gauge,
  Home,
  MessageSquareQuote,
  Mountain,
  Settings,
  Sparkles,
  Trees,
  Truck,
  X,
} from 'lucide-react';
import {
  HARVESTER_MAX_FUEL,
  JERRYCAN_COST,
  JERRYCAN_FUEL_AMOUNT,
  MAX_JERRYCANS,
  SPECIES_CONFIG,
} from '../config/constants';
import { isCreativeTestActive } from '../config/devFlags';
import { formatKeyCode } from '../config/keybindings';
import {
  computeLogsWeight,
  getEffectiveWoodValue,
  getHarvesterSpec,
  getNextUpgradeCost,
  getToolSpec,
  getTruckSpec,
  MAX_DRONES,
  type UpgradeKey,
} from '../config/upgrades';
import { useGameStore } from '../store/gameStore';
import { Minimap } from './Minimap';

function formatItalianInt(n: number): string {
  return n.toLocaleString('it-IT');
}

const UPGRADE_KEYS: readonly UpgradeKey[] = [
  'carry',
  'tool',
  'speed',
  'value',
  'harvester',
  'truck',
  'drone',
];

export function GameHUD() {
  const appScreen = useGameStore((s) => s.appScreen);
  const gameMode = useGameStore((s) => s.gameMode);
  const money = useGameStore((s) => s.money);
  const carriedCount = useGameStore((s) => s.carriedLogs.length);
  const shoulderCapacity = useGameStore((s) => s.shoulderCapacity);
  const carryLevel = useGameStore((s) => s.carryLevel);
  const toolTier = useGameStore((s) => s.toolTier);
  const unlockedToolTier = useGameStore((s) => s.unlockedToolTier);
  const toolHeat = useGameStore((s) => s.toolHeat);
  const toolOverheated = useGameStore((s) => s.toolOverheated);
  const axeStamina = useGameStore((s) => s.axeStamina);
  const axeExhausted = useGameStore((s) => s.axeExhausted);
  const speedLevel = useGameStore((s) => s.speedLevel);
  const valueLevel = useGameStore((s) => s.valueLevel);
  const harvesterLevel = useGameStore((s) => s.harvesterLevel);
  const harvesterFuel = useGameStore((s) => s.harvesterFuel);
  const jerrycans = useGameStore((s) => s.jerrycans);
  const jerrycanFuel = useGameStore((s) => s.jerrycanFuel);
  const activeHotbarSlot = useGameStore((s) => s.activeHotbarSlot);
  const setActiveHotbarSlot = useGameStore((s) => s.setActiveHotbarSlot);
  const pumpNozzleState = useGameStore((s) => s.pumpNozzleState);
  const pumpSessionLiters = useGameStore((s) => s.pumpSessionLiters);
  const pumpSessionCost = useGameStore((s) => s.pumpSessionCost);
  const fuelInteractionPrompt = useGameStore((s) => s.fuelInteractionPrompt);
  const fuelNotice = useGameStore((s) => s.fuelNotice);
  const harvesterCargoCount = useGameStore((s) => s.harvesterCargo.length);
  const inHarvester = useGameStore((s) => s.inHarvester);
  const nearHarvester = useGameStore((s) => s.nearHarvester);
  const truckLevel = useGameStore((s) => s.truckLevel);
  const truckFuel = useGameStore((s) => s.truckFuel);
  const truckCargo = useGameStore((s) => s.truckCargo);
  const inTruck = useGameStore((s) => s.inTruck);
  const nearTruck = useGameStore((s) => s.nearTruck);
  const inFuelZone = useGameStore((s) => s.inFuelZone);
  const edgeMeme = useGameStore((s) => s.edgeMeme);
  const buyJerrycan = useGameStore((s) => s.buyJerrycan);
  const useJerrycan = useGameStore((s) => s.useJerrycan);
  const droneCount = useGameStore((s) => s.droneCount);
  const collectorDroneCount = useGameStore((s) => s.collectorDroneCount);
  const totalWoodGenerated = useGameStore((s) => s.totalWoodGenerated);
  const totalWoodSold = useGameStore((s) => s.totalWoodSold);
  const isVictoryReady = useGameStore((s) => s.isVictoryReady);
  const playerLocation = useGameStore((s) => s.playerLocation);
  const peppinoDialogOpen = useGameStore((s) => s.peppinoDialogOpen);
  const setPeppinoDialogOpen = useGameStore((s) => s.setPeppinoDialogOpen);
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const upgradeModalOpen = useGameStore((s) => s.upgradeModalOpen);
  const legalModalOpen = useGameStore((s) => s.legalModalOpen);
  const binocularsActive = useGameStore((s) => s.binocularsActive);
  const binocularsZoom = useGameStore((s) => s.binocularsZoom);
  const setBinocularsActive = useGameStore((s) => s.setBinocularsActive);
  const cabinPrompt = useGameStore((s) => s.cabinPrompt);
  const teleportToValley = useGameStore((s) => s.teleportToValley);
  const returnToHome = useGameStore((s) => s.returnToHome);
  const felledCount = useGameStore((s) => s.felledCount);
  const stumpsClearedCount = useGameStore((s) => s.stumpsClearedCount);
  const totalTrees = useGameStore((s) => s.totalTrees);
  const fps = useGameStore((s) => s.fps);
  const showFps = useGameStore((s) => s.showFps);
  const npcDialogue = useGameStore((s) => s.npcDialogue);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const pointerLocked = useGameStore((s) => s.pointerLocked);
  const targetTree = useGameStore((s) => s.targetTree);
  const nearUpgradeKiosk = useGameStore((s) => s.nearUpgradeKiosk);
  const lastEarned = useGameStore((s) => s.lastEarned);
  const storageWarning = useGameStore((s) => s.storageWarning);
  const dismissStorageWarning = useGameStore((s) => s.dismissStorageWarning);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const setUpgradeModalOpen = useGameStore((s) => s.setUpgradeModalOpen);
  const keybindings = useGameStore((s) => s.keybindings);

  const [earnToast, setEarnToast] = useState<number | null>(null);
  const [memeToast, setMemeToast] = useState<string | null>(null);
  const [fuelToast, setFuelToast] = useState<string | null>(null);
  const [npcToast, setNpcToast] = useState<string | null>(null);

  useEffect(() => {
    if (!edgeMeme) return;
    setMemeToast(edgeMeme.text);
    const t = window.setTimeout(() => setMemeToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [edgeMeme]);

  useEffect(() => {
    if (!fuelNotice) return;
    setFuelToast(fuelNotice.text);
    const t = window.setTimeout(() => setFuelToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [fuelNotice]);

  useEffect(() => {
    if (!npcDialogue) return;
    setNpcToast(npcDialogue.text);
    const t = window.setTimeout(() => setNpcToast(null), 4600);
    return () => window.clearTimeout(t);
  }, [npcDialogue]);

  // Auto-save every 20 seconds + immediate save on tab hide / page reload (F5)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (useGameStore.getState().appScreen === 'playing') {
        useGameStore.getState().saveGame();
      }
    }, 20_000);

    const onBeforeUnload = () => {
      if (useGameStore.getState().appScreen === 'playing') {
        useGameStore.getState().saveGame();
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden && useGameStore.getState().appScreen === 'playing') {
        useGameStore.getState().saveGame();
      }
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (!lastEarned) return;
    setEarnToast(lastEarned.amount);
    const t = window.setTimeout(() => setEarnToast(null), 1100);
    return () => window.clearTimeout(t);
  }, [lastEarned]);

  const isTotalMode = gameMode === 'total';
  const totalGoal = isTotalMode ? totalTrees * 2 : totalTrees;
  const totalCompleted = isTotalMode ? felledCount + stumpsClearedCount : felledCount;
  const percent = totalGoal > 0 ? (totalCompleted / totalGoal) * 100 : 0;
  const woodSoldPct =
    totalWoodGenerated > 0 ? Math.min(100, (totalWoodSold / totalWoodGenerated) * 100) : 0;
  const woodSoldGoalMet = woodSoldPct >= 85;
  const harvesterCap = harvesterLevel > 0 ? getHarvesterSpec(harvesterLevel).cargoCapacity : 45;
  const truckMaxW = truckLevel > 0 ? getTruckSpec(truckLevel).maxWeight : 40;
  const truckMaxFuel = truckLevel > 0 ? getTruckSpec(truckLevel).maxFuel : 80;
  const truckFuelPct = Math.round((truckFuel / truckMaxFuel) * 100);
  const truckCurW = computeLogsWeight(truckCargo);
  const inVehicle = inHarvester || inTruck;
  const activeCount = inHarvester ? harvesterCargoCount : inTruck ? truckCurW : carriedCount;
  const activeCap = inHarvester ? harvesterCap : inTruck ? truckMaxW : shoulderCapacity;
  const isFull = activeCount >= activeCap;

  const inChopRange =
    !inVehicle && activeHotbarSlot === 1 && pumpNozzleState !== 'held' && targetTree !== null;
  const currentTool = getToolSpec(toolTier);
  const isCreative = isCreativeTestActive(gameMode);
  const fuelStationUnlocked = isCreative || harvesterLevel > 0 || truckLevel > 0;
  const jerrycanFuelPct =
    jerrycans > 0 ? Math.round((jerrycanFuel / JERRYCAN_FUEL_AMOUNT) * 100) : 0;
  const isNozzleInserted =
    pumpNozzleState === 'inserted_truck' || pumpNozzleState === 'inserted_harvester';
  const insertedTankPct =
    pumpNozzleState === 'inserted_truck'
      ? truckFuelPct
      : Math.round((harvesterFuel / HARVESTER_MAX_FUEL) * 100);

  const levels = {
    carryLevel,
    toolTier: unlockedToolTier,
    speedLevel,
    valueLevel,
    harvesterLevel,
    truckLevel,
    droneCount,
  };
  const hasAffordableUpgrade = UPGRADE_KEYS.some((k) => {
    const c = getNextUpgradeCost(k, levels);
    return c !== null && money >= c;
  });

  const targetCfg = targetTree ? SPECIES_CONFIG[targetTree.species] : null;
  const targetHpPct =
    targetTree && targetTree.maxHp > 0 ? Math.max(0, (targetTree.hp / targetTree.maxHp) * 100) : 0;
  const targetValue = targetTree ? getEffectiveWoodValue(targetTree.species, valueLevel) : 0;

  // Dynamic formatted key labels from customizable keybindings
  const kVeh = formatKeyCode(keybindings.vehicleToggle);
  const kLoad = formatKeyCode(keybindings.loadTruck);
  const kInt = formatKeyCode(keybindings.interact);
  const kCam = formatKeyCode(keybindings.cameraToggle);
  const kUpg = formatKeyCode(keybindings.upgrade);
  const kMap = formatKeyCode(keybindings.minimap);
  const kSprint = formatKeyCode(keybindings.sprint);
  const kTool = formatKeyCode(keybindings.hotbarTool);
  const kCan = formatKeyCode(keybindings.hotbarJerrycan);
  const kMove = `${formatKeyCode(keybindings.moveForward)}${formatKeyCode(keybindings.moveLeft)}${formatKeyCode(keybindings.moveBack)}${formatKeyCode(keybindings.moveRight)}`;

  const anyModalOpen =
    settingsOpen || upgradeModalOpen || legalModalOpen || peppinoDialogOpen || binocularsActive;

  if (appScreen !== 'playing') return null;

  if (binocularsActive) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between p-6">
        {/* Crisp Dual-Lens Optical Vignette Mask */}
        <div
          className="fixed inset-0"
          style={{
            background:
              'radial-gradient(circle at 38% 50%, transparent 24%, rgba(2,6,23,0.94) 37%), radial-gradient(circle at 62% 50%, transparent 24%, rgba(2,6,23,0.94) 37%)',
            mixBlendMode: 'multiply',
          }}
        />
        <div
          className="fixed inset-0"
          style={{
            background:
              'radial-gradient(ellipse 68% 58% at 50% 50%, transparent 55%, rgba(2,6,23,0.96) 86%)',
          }}
        />

        {/* Subtle Central Optical Reticle */}
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative h-24 w-24 rounded-full border border-emerald-400/35">
            <span className="absolute top-1/2 left-0 h-px w-6 -translate-y-1/2 bg-emerald-400/60" />
            <span className="absolute top-1/2 right-0 h-px w-6 -translate-y-1/2 bg-emerald-400/60" />
            <span className="absolute top-0 left-1/2 h-6 w-px -translate-x-1/2 bg-emerald-400/60" />
            <span className="absolute bottom-0 left-1/2 h-6 w-px -translate-x-1/2 bg-emerald-400/60" />
            <span className="absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/90" />
          </div>
        </div>

        {/* Top Optical Zoom Readout */}
        <div className="relative z-10 flex items-center gap-3 rounded-full border border-emerald-400/35 bg-slate-950/85 px-5 py-2 font-mono text-xs font-bold text-emerald-300 shadow-2xl backdrop-blur-md">
          <span>BINOCOLO PANORAMICO</span>
          <span className="text-slate-600">•</span>
          <span className="text-amber-300">ZOOM {binocularsZoom.toFixed(1)}×</span>
          <span className="text-slate-500">(Rotella 2×–8×)</span>
        </div>

        {/* Bottom Exit Hint */}
        <div className="pointer-events-auto relative z-10 flex items-center gap-3 rounded-full border border-white/15 bg-slate-950/85 px-5 py-2 text-xs font-semibold text-slate-200 shadow-xl backdrop-blur-md">
          <span>Muovi o trascina il mouse per esplorare la vallata</span>
          <span className="text-slate-600">•</span>
          <button
            type="button"
            onClick={() => setBinocularsActive(false)}
            className="cursor-pointer rounded-full bg-emerald-500 px-3 py-1 font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            Esci [{kInt} / ESC]
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4">
      {/* Top Area */}
      <div className="flex flex-col items-center gap-2.5">
        <div className="flex w-full items-start justify-between gap-3">
          {/* Left: Money, Carry/Cargo Capacity, Upgrade Button & Drones */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {isCreative && (
              <div className="rounded-xl border border-fuchsia-400/50 bg-fuchsia-950/85 px-2.5 py-2 font-mono text-[11px] font-extrabold tracking-wider text-fuchsia-200 shadow-lg backdrop-blur-md">
                DEV TEST
              </div>
            )}
            <div className="relative flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/75 px-3.5 py-2 shadow-lg backdrop-blur-md">
              <Coins className="h-4 w-4 text-amber-400" />
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Soldi
              </span>
              <span className="font-mono text-base font-bold text-amber-300">
                ${formatItalianInt(money)}
              </span>
              {earnToast !== null && (
                <span className="absolute -bottom-7 left-1/2 -translate-x-1/2 rounded-md bg-emerald-500/90 px-2 py-0.5 font-mono text-xs font-bold text-slate-950 shadow">
                  +${earnToast}
                </span>
              )}
            </div>

            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 shadow-lg backdrop-blur-md transition-colors ${
                isFull
                  ? 'border-amber-400/70 bg-amber-950/85'
                  : 'border-white/15 bg-slate-950/75'
              }`}
            >
              {inVehicle ? (
                <Truck className={`h-4 w-4 ${isFull ? 'text-amber-300' : 'text-amber-400'}`} />
              ) : (
                <Backpack className={`h-4 w-4 ${isFull ? 'text-amber-300' : 'text-emerald-400'}`} />
              )}
              <span className="text-xs font-medium uppercase tracking-wider text-slate-300">
                {inHarvester ? 'Cargo' : inTruck ? 'Peso' : 'Spalle'}
              </span>
              <span
                className={`font-mono text-base font-bold ${
                  isFull ? 'text-amber-300' : 'text-white'
                }`}
              >
                {activeCount} / {activeCap}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setUpgradeModalOpen(true)}
              className={`relative flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold shadow-lg backdrop-blur-md transition active:scale-[0.98] ${
                hasAffordableUpgrade
                  ? 'border-emerald-400/70 bg-emerald-950/85 text-emerald-200 hover:bg-emerald-900/90'
                  : 'border-white/15 bg-slate-950/80 text-white hover:border-emerald-400/40 hover:bg-slate-900/90'
              }`}
              title="Apri Officina & Showroom Upgrade (U)"
            >
              <Sparkles className="h-4 w-4 text-emerald-400" />
              <span>Upgrade</span>
              <kbd className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                {kUpg}
              </kbd>
              {hasAffordableUpgrade && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950" />
              )}
            </button>

            {(droneCount > 0 || collectorDroneCount > 0) && (
              <div className="hidden items-center gap-1.5 rounded-xl border border-sky-400/30 bg-slate-950/75 px-3 py-2 text-xs font-semibold text-sky-200 shadow-lg backdrop-blur-md lg:flex">
                <Bot className="h-4 w-4 text-sky-400" />
                <span className="font-mono">
                  {droneCount}/{MAX_DRONES}
                  {collectorDroneCount > 0 ? ` • R:${collectorDroneCount}` : ''}
                </span>
              </div>
            )}
          </div>

          {/* Center: Viral Global Forest Deforestation Progress Bar */}
          <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-emerald-400/25 bg-slate-950/80 px-5 py-3 shadow-2xl backdrop-blur-md">
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trees className="h-5 w-5 text-emerald-400" />
                <span className="text-sm font-bold tracking-wide text-white sm:text-base">
                  {isTotalMode ? 'Disboscamento Totale:' : 'Foresta Disboscata:'}{' '}
                  <span className="font-mono text-emerald-400">{percent.toFixed(2)}%</span>
                </span>
              </div>
              <span className="font-mono text-xs font-semibold text-slate-300 sm:text-sm">
                {isTotalMode
                  ? `(${formatItalianInt(totalCompleted)} / ${formatItalianInt(totalGoal)} • Ceppi: ${formatItalianInt(stumpsClearedCount)})`
                  : `(${formatItalianInt(felledCount)} / ${formatItalianInt(totalTrees)} alberi)`}
              </span>
            </div>

            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800/90 ring-1 ring-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-lime-400 to-amber-400 transition-[width] duration-300"
                style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
              />
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-300">Legna Venduta:</span>
                <span
                  className={`font-mono font-bold ${
                    woodSoldGoalMet ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {woodSoldPct.toFixed(1)}% / 85%
                </span>
                {woodSoldGoalMet && (
                  <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 ring-1 ring-emerald-400/40">
                    ✓ SOGLIA 85%
                  </span>
                )}
              </div>
              {isVictoryReady ? (
                <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-mono text-[10px] font-extrabold text-amber-300 ring-1 ring-amber-400/50">
                  ★ OBIETTIVO COMPLETATO
                </span>
              ) : (
                <span className="font-mono text-slate-400">
                  {formatItalianInt(totalWoodSold)} / {formatItalianInt(totalWoodGenerated)} tronchi
                </span>
              )}
            </div>
          </div>

          {/* Right: Slim Menu / Pause Button (+ optional FPS badge toggled in Settings) */}
          <div className="pointer-events-auto flex items-center gap-2">
            {showFps && (
              <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/75 px-2.5 py-2 shadow-lg backdrop-blur-md">
                <Gauge className="h-4 w-4 text-sky-400" />
                <span
                  className={`font-mono text-xs font-bold sm:text-sm ${
                    fps >= 55 ? 'text-emerald-400' : fps >= 35 ? 'text-amber-400' : 'text-rose-400'
                  }`}
                >
                  {fps}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:border-emerald-400/50 hover:bg-slate-900/90 active:scale-[0.98]"
              title="Menu, Impostazioni, Comandi e Salvataggio (ESC)"
            >
              <Settings className="h-4 w-4 text-emerald-400" />
              <span>Menu</span>
              <kbd className="hidden rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 sm:inline">
                ESC
              </kbd>
            </button>
          </div>
        </div>

        {/* Non-intrusive top status banners */}
        {storageWarning && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/90 px-4 py-1.5 text-xs font-medium text-rose-200 shadow-xl backdrop-blur-md">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{storageWarning}</span>
            <button
              type="button"
              onClick={dismissStorageWarning}
              className="ml-1 cursor-pointer rounded p-0.5 text-rose-300 hover:bg-white/10"
              aria-label="Chiudi avviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Kiosk NPC Vendor Dynamic Subtitle Bubble */}
        {npcToast && (
          <div className="flex max-w-lg items-center gap-2.5 rounded-2xl border border-emerald-400/45 bg-slate-950/90 px-4 py-2 text-xs font-medium text-slate-100 shadow-2xl backdrop-blur-md sm:text-sm">
            <MessageSquareQuote className="h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <span className="mr-1.5 font-bold text-emerald-300">Peppino (Chiosco):</span>
              <span className="italic">&ldquo;{npcToast}&rdquo;</span>
            </div>
          </div>
        )}

        {/* Victory Ready Banner: Talk to Peppino at the Kiosk! */}
        {isVictoryReady && playerLocation === 'valley' && !peppinoDialogOpen && (
          <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-amber-400/70 bg-gradient-to-r from-amber-950/90 via-emerald-950/90 to-amber-950/90 px-5 py-2 text-xs font-extrabold text-amber-200 shadow-2xl backdrop-blur-md sm:text-sm">
            <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-amber-400" />
            <span>Ce l&apos;hai fatta! Vai a parlare con Peppino al chiosco.</span>
            <button
              type="button"
              onClick={() => setPeppinoDialogOpen(true)}
              className="cursor-pointer rounded-lg bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
            >
              Parla con Peppino
            </button>
          </div>
        )}

        {/* Contextual Cabin Interaction Prompt (Sit / Drink Tea / Binoculars) */}
        {playerLocation === 'cabin' && cabinPrompt && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/55 bg-slate-950/90 px-4 py-1.5 text-xs font-semibold text-amber-200 shadow-xl backdrop-blur-md sm:text-sm">
            <Mountain className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{cabinPrompt}</span>
          </div>
        )}

        {/* Mountain Cabin Post-Ending Exploration Bar */}
        {playerLocation === 'cabin' && (
          <div className="pointer-events-auto flex flex-wrap items-center gap-2.5 rounded-2xl border border-amber-400/45 bg-slate-950/85 px-4 py-2 text-xs font-semibold text-amber-100 shadow-2xl backdrop-blur-md">
            <Mountain className="h-4 w-4 text-amber-400" />
            <span>Baita Panoramica in Vetta — Esplora la Sala dei Trofei e la Terrazza</span>
            <button
              type="button"
              onClick={teleportToValley}
              className="ml-1 cursor-pointer rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-slate-950 transition hover:bg-emerald-400"
            >
              Torna in Vallata
            </button>
            <button
              type="button"
              onClick={returnToHome}
              className="flex cursor-pointer items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition hover:bg-slate-700"
            >
              <Home className="h-3.5 w-3.5 text-emerald-400" />
              Home
            </button>
          </div>
        )}

        {/* World-Edge Meme Toast */}
        {memeToast && (
          <div className="rounded-xl border border-amber-400/50 bg-slate-950/90 px-4 py-2 text-xs font-bold text-amber-200 shadow-2xl backdrop-blur-md sm:text-sm">
            🌲 {memeToast}
          </div>
        )}

        {/* Fuel Notice Toast */}
        {fuelToast && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/55 bg-slate-950/90 px-4 py-1.5 text-xs font-bold text-amber-200 shadow-2xl backdrop-blur-md sm:text-sm">
            <Fuel className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{fuelToast}</span>
          </div>
        )}

        {/* Active Physical Pump Dispensing Live Readout */}
        {isNozzleInserted && (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-400/55 bg-emerald-950/90 px-4 py-2 text-xs font-semibold text-emerald-100 shadow-xl backdrop-blur-md">
            <Fuel className="h-4 w-4 animate-pulse text-emerald-400" />
            <span>
              Rifornimento {pumpNozzleState === 'inserted_truck' ? 'Camion' : 'Harvester'}:{' '}
              <span className="font-mono font-bold text-white">{insertedTankPct}%</span>
            </span>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-900">
              <div
                className="h-full bg-emerald-400 transition-[width] duration-100"
                style={{ width: `${insertedTankPct}%` }}
              />
            </div>
            <span className="font-mono text-emerald-300">{pumpSessionLiters.toFixed(1)} L</span>
            <span className="font-mono font-bold text-amber-300">${pumpSessionCost}</span>
          </div>
        )}

        {/* Contextual Fuel Nozzle / Jerrycan Prompt */}
        {!inVehicle && fuelInteractionPrompt && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/55 bg-slate-950/90 px-4 py-1.5 text-xs font-semibold text-emerald-200 shadow-xl backdrop-blur-md sm:text-sm">
            <Fuel className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{fuelInteractionPrompt}</span>
          </div>
        )}

        {((inHarvester && harvesterFuel <= 0.05) || (inTruck && truckFuel <= 0.05)) && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-400/70 bg-rose-950/90 px-4 py-1.5 text-xs font-bold text-rose-200 shadow-xl backdrop-blur-md sm:text-sm">
            <Fuel className="h-4 w-4 shrink-0 animate-pulse text-rose-400" />
            <span>
              Serbatoio vuoto — vai alla Pompa Carburante o premi{' '}
              <span className="font-mono text-white">{kLoad}</span> per usare una Tanica ({jerrycans})
            </span>
          </div>
        )}

        {inVehicle && inFuelZone && (
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-emerald-400/50 bg-emerald-950/85 px-4 py-1.5 text-xs font-semibold text-emerald-200 shadow-lg backdrop-blur-md">
            <Fuel className="h-4 w-4 text-emerald-400" />
            <span>
              Stazione Carburante — Scendi con{' '}
              <span className="font-mono font-bold text-white">{kVeh}</span> e prendi la pistola con{' '}
              <span className="font-mono font-bold text-white">{kInt}</span>
            </span>
            <button
              type="button"
              disabled={jerrycans >= MAX_JERRYCANS || money < JERRYCAN_COST}
              onClick={buyJerrycan}
              className={`ml-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                jerrycans < MAX_JERRYCANS && money >= JERRYCAN_COST
                  ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'cursor-not-allowed bg-slate-800 text-slate-500'
              }`}
            >
              +Tanica (${JERRYCAN_COST}) [{jerrycans}/{MAX_JERRYCANS}]
            </button>
          </div>
        )}

        {isFull && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-950/90 px-4 py-1.5 text-xs font-bold text-amber-200 shadow-xl backdrop-blur-md sm:text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              {inHarvester
                ? 'Cargo Harvester pieno! Passa sulla Piazzola Scarico Legna'
                : 'Spalle piene! Torna alla Piazzola Scarico Legna'}
            </span>
          </div>
        )}

        {!inVehicle && nearTruck && truckLevel > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-sky-400/50 bg-slate-950/85 px-4 py-1.5 text-xs font-semibold text-sky-200 shadow-lg backdrop-blur-md">
              <Truck className="h-4 w-4 text-sky-400" />
              <span>
                Premi <span className="font-mono font-bold text-white">{kVeh}</span> per salire sul{' '}
                {getTruckSpec(truckLevel).name}
              </span>
            </div>
            {carriedCount > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-950/90 px-4 py-1.5 text-xs font-bold text-emerald-200 shadow-lg backdrop-blur-md">
                <Backpack className="h-4 w-4 text-emerald-400" />
                <span>
                  Premi <span className="font-mono text-white">{kLoad}</span> per caricare i tronchi
                  nel camion ({carriedCount})
                </span>
              </div>
            )}
          </div>
        )}

        {!inVehicle && nearHarvester && harvesterLevel > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-slate-950/85 px-4 py-1.5 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md">
            <Truck className="h-4 w-4 text-amber-400" />
            <span>
              Premi <span className="font-mono font-bold text-white">{kVeh}</span> per salire
              sull&apos;Harvester Forestale
            </span>
          </div>
        )}

        {!inHarvester && nearUpgradeKiosk && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/85 px-4 py-1.5 text-xs font-semibold text-emerald-200 shadow-lg backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span>
              {isVictoryReady ? (
                <>
                  Peppino ti aspetta! Premi{' '}
                  <span className="font-mono font-bold text-amber-300">{kInt}</span> per parlare con
                  Peppino • <span className="font-mono font-bold text-white">{kUpg}</span> Upgrade
                </>
              ) : (
                <>
                  Chiosco Upgrade — Premi{' '}
                  <span className="font-mono font-bold text-white">{kInt}</span> o{' '}
                  <span className="font-mono font-bold text-white">{kUpg}</span> per potenziare
                </>
              )}
            </span>
          </div>
        )}

        {!inVehicle && !anyModalOpen && cameraMode === 'first' && !pointerLocked && (
          <div className="rounded-xl border border-sky-400/35 bg-slate-950/80 px-4 py-1.5 text-xs font-medium text-sky-200 shadow-lg backdrop-blur-md">
            Clicca sullo schermo per bloccare il cursore in 1ª Persona • Premi{' '}
            <span className="font-mono font-bold text-white">{kCam}</span> per tornare in 3ª Persona
          </div>
        )}
      </div>

      {/* Screen Center: ONLY the minimalist crosshair (hidden while driving) */}
      {!inVehicle && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
          <div
            className={`relative transition-transform duration-150 ${
              inChopRange ? 'scale-125' : 'scale-100'
            } ${cameraMode === 'first' ? 'h-5 w-5 opacity-95' : 'h-3.5 w-3.5 opacity-60'}`}
          >
            {cameraMode === 'first' && (
              <>
                <span
                  className={`absolute top-1/2 left-0 h-0.5 w-1.5 -translate-y-1/2 rounded shadow transition-colors ${
                    inChopRange ? 'bg-amber-400' : 'bg-white/90'
                  }`}
                />
                <span
                  className={`absolute top-1/2 right-0 h-0.5 w-1.5 -translate-y-1/2 rounded shadow transition-colors ${
                    inChopRange ? 'bg-amber-400' : 'bg-white/90'
                  }`}
                />
                <span
                  className={`absolute top-0 left-1/2 h-1.5 w-0.5 -translate-x-1/2 rounded shadow transition-colors ${
                    inChopRange ? 'bg-amber-400' : 'bg-white/90'
                  }`}
                />
                <span
                  className={`absolute bottom-0 left-1/2 h-1.5 w-0.5 -translate-x-1/2 rounded shadow transition-colors ${
                    inChopRange ? 'bg-amber-400' : 'bg-white/90'
                  }`}
                />
              </>
            )}
            <span
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full shadow transition-all ${
                inChopRange
                  ? 'h-1.5 w-1.5 bg-amber-400 ring-2 ring-amber-400/35'
                  : 'h-1 w-1 bg-white/85'
              }`}
            />
          </div>
        </div>
      )}

      {/* Bottom Row: Left Controls Legend | Right Compact Target Tree Widget */}
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="inline-flex w-fit items-center gap-2 rounded-lg border border-white/10 bg-slate-950/70 px-3 py-1 text-xs text-slate-200 backdrop-blur-md">
            {inHarvester ? (
              <>
                <Truck className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-semibold text-amber-300">
                  Harvester X1 (Lv. {harvesterLevel})
                </span>
                <span className="text-slate-500">•</span>
                <div className="flex items-center gap-1.5">
                  <Fuel
                    className={`h-3.5 w-3.5 ${
                      harvesterFuel <= 15
                        ? 'animate-pulse text-rose-400'
                        : harvesterFuel <= 35
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                    }`}
                  />
                  <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-[width] duration-100 ${
                        harvesterFuel <= 15
                          ? 'bg-rose-500'
                          : harvesterFuel <= 35
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                      }`}
                      style={{
                        width: `${Math.round((harvesterFuel / HARVESTER_MAX_FUEL) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[11px] font-bold text-slate-200">
                    {Math.round(harvesterFuel)}%
                  </span>
                </div>
                <button
                  type="button"
                  disabled={jerrycans <= 0 || harvesterFuel >= HARVESTER_MAX_FUEL - 0.5}
                  onClick={useJerrycan}
                  className={`pointer-events-auto ml-1 rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                    jerrycans > 0 && harvesterFuel < HARVESTER_MAX_FUEL - 0.5
                      ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'cursor-not-allowed bg-slate-800 text-slate-500'
                  }`}
                  title="Usa una tanica portatile (+35% carburante) [G]"
                >
                  Tanica [G]: {jerrycans}
                </button>
              </>
            ) : inTruck ? (
              <>
                <Truck className="h-3.5 w-3.5 text-sky-400" />
                <span className="font-semibold text-sky-300">
                  {getTruckSpec(truckLevel).name}
                </span>
                <span className="text-slate-500">•</span>
                <span className="font-mono text-[11px] text-emerald-300">
                  {truckCurW}/{truckMaxW} peso
                </span>
                <span className="text-slate-500">•</span>
                <div className="flex items-center gap-1.5">
                  <Fuel
                    className={`h-3.5 w-3.5 ${
                      truckFuelPct <= 15
                        ? 'animate-pulse text-rose-400'
                        : truckFuelPct <= 35
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                    }`}
                  />
                  <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-[width] duration-100 ${
                        truckFuelPct <= 15
                          ? 'bg-rose-500'
                          : truckFuelPct <= 35
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                      }`}
                      style={{ width: `${truckFuelPct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] font-bold text-slate-200">
                    {truckFuelPct}%
                  </span>
                </div>
                <button
                  type="button"
                  disabled={jerrycans <= 0 || truckFuel >= truckMaxFuel - 0.5}
                  onClick={useJerrycan}
                  className={`pointer-events-auto ml-1 rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                    jerrycans > 0 && truckFuel < truckMaxFuel - 0.5
                      ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300'
                      : 'cursor-not-allowed bg-slate-800 text-slate-500'
                  }`}
                  title="Usa una tanica portatile (+35L carburante) [G]"
                >
                  Tanica [G]: {jerrycans}
                </button>
              </>
            ) : (
              <>
                <Axe className="h-3.5 w-3.5 text-amber-400" />
                <span className="font-semibold text-white">{currentTool.name}</span>
                <span className="text-slate-500">•</span>
                <span className="font-mono text-[11px] text-emerald-300">
                  {currentTool.damage} dmg
                </span>
                {!currentTool.isChainsaw && (axeStamina < 0.98 || axeExhausted) && (
                  <div className="ml-2 flex items-center gap-1.5 border-l border-white/15 pl-2">
                    <span className="text-[10px] font-semibold text-slate-400">FIATO</span>
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-[width] duration-75 ${
                          axeExhausted
                            ? 'bg-rose-500'
                            : axeStamina < 0.3
                              ? 'bg-amber-400'
                              : 'bg-sky-400'
                        }`}
                        style={{ width: `${Math.round(axeStamina * 100)}%` }}
                      />
                    </div>
                    {axeExhausted && (
                      <span className="text-[10px] font-bold text-rose-400">AFFATICATO</span>
                    )}
                  </div>
                )}
                {currentTool.isChainsaw && (toolHeat > 0.02 || toolOverheated) && (
                  <div className="ml-2 flex items-center gap-1.5 border-l border-white/15 pl-2">
                    <Flame
                      className={`h-3.5 w-3.5 ${
                        toolOverheated
                          ? 'animate-pulse text-rose-400'
                          : toolHeat > 0.72
                            ? 'text-amber-400'
                            : 'text-orange-300'
                      }`}
                    />
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-[width] duration-75 ${
                          toolOverheated
                            ? 'bg-rose-500'
                            : toolHeat > 0.72
                              ? 'bg-amber-400'
                              : 'bg-orange-400'
                        }`}
                        style={{ width: `${Math.round(toolHeat * 100)}%` }}
                      />
                    </div>
                    {toolOverheated && (
                      <span className="text-[10px] font-bold text-rose-400">SURRISCALDATA</span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2 text-xs text-slate-300 backdrop-blur-md">
            {inHarvester ? (
              <>
                <span className="font-semibold text-amber-300">{kMove}</span> Guida
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-white">{kSprint}</span> Turbo
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-amber-300">{kLoad}</span> Tanica
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-sky-300">{kVeh}</span> Scendi
              </>
            ) : inTruck ? (
              <>
                <span className="font-semibold text-sky-300">{kMove}</span> Guida Camion
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-white">{kSprint}</span> Turbo
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-amber-300">{kLoad}</span> Tanica
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-sky-300">{kVeh}</span> Scendi
              </>
            ) : (
              <>
                <span className="font-semibold text-emerald-400">{kMove}</span> Muovi
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-amber-300">
                  {kTool}/{kCan}
                </span>{' '}
                Mano
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-amber-300">Click Sx</span>{' '}
                {activeHotbarSlot === 2 ? 'Versa' : 'Taglia'}
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-emerald-300">{kInt}</span> Pompa / Raccogli
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-sky-300">{kCam}</span> 1ª/3ª
                <span className="mx-1.5 text-slate-600">|</span>
                <span className="font-semibold text-slate-200">{kMap}</span> Mappa
              </>
            )}
          </div>
        </div>

        {/* Bottom-Center Compact Hand Hotbar (On Foot Only) */}
        {!inVehicle && (
          <div className="pointer-events-auto flex flex-col items-center gap-1.5">
            {pumpNozzleState === 'held' && (
              <div className="flex items-center gap-2 rounded-full border border-emerald-400/60 bg-emerald-950/90 px-3.5 py-1 text-[11px] font-bold text-emerald-200 shadow-lg backdrop-blur-md">
                <Fuel className="h-3.5 w-3.5 text-emerald-400" />
                <span>Pistola Pompa in mano • Inserisci nel serbatoio [E]</span>
              </div>
            )}

            <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-slate-950/80 p-1.5 shadow-2xl backdrop-blur-md">
              {/* Slot [1]: Equipped Cutting Tool */}
              <button
                type="button"
                onClick={() => pumpNozzleState !== 'held' && setActiveHotbarSlot(1)}
                className={`relative flex w-36 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                  pumpNozzleState !== 'held' && activeHotbarSlot === 1
                    ? 'border-amber-400/80 bg-amber-500/15 text-white shadow-inner'
                    : 'border-white/10 bg-slate-900/65 text-slate-300 hover:border-white/25 hover:bg-slate-800/80'
                }`}
                title="Seleziona Attrezzo di Taglio [1]"
              >
                <kbd className="absolute top-1 right-1.5 rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[9px] font-bold text-slate-300">
                  {kTool}
                </kbd>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                  <Axe className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1 pr-3">
                  <div className="truncate text-[11px] font-bold">{currentTool.name}</div>
                  <div className="font-mono text-[10px] text-emerald-300">
                    {currentTool.damage} dmg
                  </div>
                </div>
              </button>

              {/* Slot [2]: Portable Fuel Jerrycan */}
              <div
                onClick={() => pumpNozzleState !== 'held' && setActiveHotbarSlot(2)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && pumpNozzleState !== 'held') {
                    setActiveHotbarSlot(2);
                  }
                }}
                className={`relative flex w-44 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                  pumpNozzleState !== 'held' && activeHotbarSlot === 2
                    ? 'border-rose-400/80 bg-rose-500/15 text-white shadow-inner'
                    : 'border-white/10 bg-slate-900/65 text-slate-300 hover:border-white/25 hover:bg-slate-800/80'
                }`}
                title="Seleziona Tanica di Benzina [2]"
              >
                <kbd className="absolute top-1 right-1.5 rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[9px] font-bold text-slate-300">
                  {kCan}
                </kbd>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    jerrycans > 0 ? 'bg-rose-500/20 text-rose-400' : 'bg-slate-800 text-slate-500'
                  }`}
                >
                  <Fuel className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1 pr-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <span>Tanica</span>
                    <span className="rounded bg-slate-800 px-1 py-0.2 font-mono text-[10px] text-amber-300">
                      ×{jerrycans}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400 transition-[width] duration-100"
                        style={{ width: `${jerrycanFuelPct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[9px] text-slate-300">
                      {Math.round(jerrycanFuel)}L
                    </span>
                  </div>
                </div>
                {fuelStationUnlocked && inFuelZone && (
                  <button
                    type="button"
                    disabled={jerrycans >= MAX_JERRYCANS || money < JERRYCAN_COST}
                    onClick={(e) => {
                      e.stopPropagation();
                      buyJerrycan();
                    }}
                    className={`rounded-lg px-2 py-1 font-mono text-[10px] font-bold transition ${
                      jerrycans < MAX_JERRYCANS && money >= JERRYCAN_COST
                        ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300'
                        : 'cursor-not-allowed bg-slate-800 text-slate-500'
                    }`}
                    title={`Compra tanica piena (+${JERRYCAN_FUEL_AMOUNT}L) per $${JERRYCAN_COST}`}
                  >
                    +${JERRYCAN_COST}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Bottom-Right Stack: Interactive Minimap + Compact Target Tree Widget */}
        <div className="flex flex-col items-end gap-2">
          {!inVehicle && targetTree && targetCfg && (
            <div className="w-60 shrink-0 rounded-xl border border-emerald-400/30 bg-slate-950/85 px-3.5 py-2.5 shadow-2xl backdrop-blur-md">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 font-bold text-white">
                  <Axe className="h-3.5 w-3.5 text-amber-400" />
                  <span>{targetTree.isStump ? `Ceppo di ${targetCfg.label}` : targetCfg.label}</span>
                </div>
                <span className="font-mono font-semibold text-emerald-300">
                  {targetTree.hp} / {targetTree.maxHp} HP
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-[width] duration-100"
                  style={{ width: `${targetHpPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>[Click Sx / F] Taglia</span>
                <span className="font-mono font-semibold text-amber-300">
                  ${targetValue}/tronco
                </span>
              </div>
            </div>
          )}
          <Minimap />
        </div>
      </div>
    </div>
  );
}
