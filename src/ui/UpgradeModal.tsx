import { useEffect, useRef, useState } from 'react';
import {
  Axe,
  Backpack,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Cpu,
  Footprints,
  Fuel,
  Lock,
  Sparkles,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';
import { JERRYCAN_COST, JERRYCAN_FUEL_AMOUNT, MAX_JERRYCANS } from '../config/constants';
import { isCreativeTestActive } from '../config/devFlags';
import {
  CARRY_CAPACITY_LEVELS,
  COLLECTOR_DRONE_COSTS,
  DRONE_COSTS,
  FUEL_STATION_STYLE_SPECS,
  getHarvesterSpec,
  getNextUpgradeCost,
  getSpeedMultiplier,
  getTruckSpec,
  getWoodValueMultiplier,
  HARVESTER_SPECS,
  MAX_CARRY_LEVEL,
  MAX_COLLECTOR_DRONES,
  MAX_DRONES,
  MAX_FUEL_STATION_STYLE_LEVEL,
  MAX_HARVESTER_LEVEL,
  MAX_SAWMILL_STYLE_LEVEL,
  MAX_SPEED_LEVEL,
  MAX_TRUCK_LEVEL,
  MAX_VALUE_LEVEL,
  SAWMILL_STYLE_SPECS,
  TOOL_TIERS,
  TRUCK_SPECS,
  type UpgradeKey,
} from '../config/upgrades';
import { useGameStore } from '../store/gameStore';
import { ShowroomPreview3D, type ShowroomModelId } from './ShowroomPreview3D';

function formatIt(n: number): string {
  return n.toLocaleString('it-IT');
}

interface CarouselEntry {
  id: ShowroomModelId;
  kind:
    | 'tool'
    | 'harvester'
    | 'truck'
    | 'drone'
    | 'collectorDrone'
    | 'sawmillStyle'
    | 'fuelStationStyle';
  tier?: number;
  title: string;
  category: string;
  description: string;
}

const CAROUSEL_ENTRIES: readonly CarouselEntry[] = [
  ...TOOL_TIERS.map((t): CarouselEntry => ({
    id: `tool-${t.tier}` as ShowroomModelId,
    kind: 'tool',
    tier: t.tier,
    title: t.name,
    category: t.isChainsaw ? `Motosega · Tier ${t.tier}` : `Ascia · Tier ${t.tier}`,
    description: t.shortDesc,
  })),
  {
    id: 'machine-truck-1',
    kind: 'truck',
    title: 'Camion Forestale',
    category: 'Trasporto · 3 Tier',
    description: 'Carico manuale con peso per specie e guida fluida sopra i ceppi.',
  },
  {
    id: 'machine-harvester',
    kind: 'harvester',
    title: 'Harvester Forestale X1',
    category: 'Abbattitrice Cingolata',
    description: 'Lama frontale multi-albero, cargo elevato e stazione carburante dedicata.',
  },
  {
    id: 'machine-drone',
    kind: 'drone',
    title: 'Drone Taglialegna AI',
    category: 'Automazione Taglio · Max 6',
    description: 'Abbatte gli alberi vivi e consegna i tronchi alla segheria in autonomia.',
  },
  {
    id: 'machine-collector-drone',
    kind: 'collectorDrone',
    title: 'Drone Raccoglitore AI',
    category: 'Logistica Late-Game · Max 6',
    description: 'Raccoglie automaticamente i tronchi a terra e li vende alla segheria ($ e % vendita).',
  },
  {
    id: 'style-sawmill-1',
    kind: 'sawmillStyle',
    title: 'Segheria Centrale (Estetica)',
    category: 'Stile Cumulativo · 3 Livelli',
    description: 'Upgrade puramente estetico: trasforma la segheria in un polo industriale completo.',
  },
  {
    id: 'style-fuel-1',
    kind: 'fuelStationStyle',
    title: 'Stazione Carburante (Estetica)',
    category: 'Stile Cumulativo · 3 Livelli',
    description: 'Upgrade puramente estetico: asfalto, pensilina LED, doppia isola e totem prezzi.',
  },
];

export function UpgradeModal() {
  const open = useGameStore((s) => s.upgradeModalOpen);
  const setOpen = useGameStore((s) => s.setUpgradeModalOpen);
  const money = useGameStore((s) => s.money);
  const gameMode = useGameStore((s) => s.gameMode);
  const isCreative = isCreativeTestActive(gameMode);
  const carryLevel = useGameStore((s) => s.carryLevel);
  const toolTier = useGameStore((s) => s.toolTier);
  const unlockedToolTier = useGameStore((s) => s.unlockedToolTier);
  const speedLevel = useGameStore((s) => s.speedLevel);
  const valueLevel = useGameStore((s) => s.valueLevel);
  const harvesterLevel = useGameStore((s) => s.harvesterLevel);
  const truckLevel = useGameStore((s) => s.truckLevel);
  const jerrycans = useGameStore((s) => s.jerrycans);
  const droneCount = useGameStore((s) => s.droneCount);
  const collectorDroneCount = useGameStore((s) => s.collectorDroneCount);
  const sawmillStyleLevel = useGameStore((s) => s.sawmillStyleLevel);
  const fuelStationStyleLevel = useGameStore((s) => s.fuelStationStyleLevel);
  const buyUpgrade = useGameStore((s) => s.buyUpgrade);
  const buyJerrycan = useGameStore((s) => s.buyJerrycan);
  const equipToolTier = useGameStore((s) => s.equipToolTier);
  const triggerNpcDialogue = useGameStore((s) => s.triggerNpcDialogue);

  const [carouselIdx, setCarouselIdx] = useState(0);
  const [justBought, setJustBought] = useState<string | null>(null);
  const boughtInSessionRef = useRef(false);

  useEffect(() => {
    if (open) {
      boughtInSessionRef.current = false;
      setCarouselIdx(Math.max(0, Math.min(CAROUSEL_ENTRIES.length - 1, toolTier - 1)));
    }
  }, [open, toolTier]);

  const handleClose = () => {
    if (!boughtInSessionRef.current) {
      triggerNpcDialogue(money < 75 ? 'broke' : 'browse');
    }
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setCarouselIdx((i) => (i - 1 + CAROUSEL_ENTRIES.length) % CAROUSEL_ENTRIES.length);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setCarouselIdx((i) => (i + 1) % CAROUSEL_ENTRIES.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const entry = CAROUSEL_ENTRIES[carouselIdx];
  const levels = {
    carryLevel,
    toolTier: unlockedToolTier,
    speedLevel,
    valueLevel,
    harvesterLevel,
    truckLevel,
    droneCount,
    collectorDroneCount,
    sawmillStyleLevel,
    fuelStationStyleLevel,
  };

  const flashPurchase = (id: string) => {
    boughtInSessionRef.current = true;
    setJustBought(id);
    window.setTimeout(() => setJustBought((prev) => (prev === id ? null : prev)), 600);
  };

  const handleBuy = (key: UpgradeKey, flashId: string) => {
    if (buyUpgrade(key)) flashPurchase(flashId);
  };

  let stats: Array<{ label: string; value: string }> = [];
  if (entry.kind === 'tool' && entry.tier !== undefined) {
    const spec = TOOL_TIERS[entry.tier - 1];
    stats = [
      { label: 'Danno', value: `${spec.damage}` },
      { label: 'Cadenza', value: `${(1 / spec.cooldown).toFixed(1)}/s` },
      { label: 'Raggio', value: `${spec.range.toFixed(1)}m` },
    ];
  } else if (entry.kind === 'truck') {
    const previewTier = Math.min(MAX_TRUCK_LEVEL, Math.max(1, truckLevel === 0 ? 1 : truckLevel));
    const spec = getTruckSpec(previewTier);
    stats = [
      { label: 'Tier', value: `${truckLevel}/${MAX_TRUCK_LEVEL}` },
      { label: 'Portata', value: `${spec.maxWeight} peso` },
      { label: 'Velocità', value: `${spec.driveSpeed} m/s` },
    ];
  } else if (entry.kind === 'harvester') {
    const spec = harvesterLevel > 0 ? getHarvesterSpec(harvesterLevel) : HARVESTER_SPECS[0];
    stats = [
      { label: 'Livello', value: `${harvesterLevel}/${MAX_HARVESTER_LEVEL}` },
      { label: 'Cargo', value: `${spec.cargoCapacity}` },
      { label: 'Potenza', value: `${spec.cutDamage}` },
    ];
  } else if (entry.kind === 'drone') {
    stats = [
      { label: 'Attivi', value: `${droneCount}/${MAX_DRONES}` },
      { label: 'Guida', value: 'Auto AI' },
      { label: 'Ruolo', value: 'Taglio' },
    ];
  } else if (entry.kind === 'collectorDrone') {
    stats = [
      { label: 'Attivi', value: `${collectorDroneCount}/${MAX_COLLECTOR_DRONES}` },
      { label: 'Ruolo', value: 'Raccolta' },
      { label: 'Vendita', value: 'Auto $' },
    ];
  } else if (entry.kind === 'sawmillStyle') {
    const nextSpec =
      SAWMILL_STYLE_SPECS[Math.min(MAX_SAWMILL_STYLE_LEVEL - 1, sawmillStyleLevel)];
    stats = [
      { label: 'Livello', value: `${sawmillStyleLevel}/${MAX_SAWMILL_STYLE_LEVEL}` },
      { label: 'Tipo', value: 'Estetico' },
      { label: 'Layout', value: nextSpec.name.split(' ')[0] },
    ];
  } else {
    const nextSpec =
      FUEL_STATION_STYLE_SPECS[Math.min(MAX_FUEL_STATION_STYLE_LEVEL - 1, fuelStationStyleLevel)];
    stats = [
      { label: 'Livello', value: `${fuelStationStyleLevel}/${MAX_FUEL_STATION_STYLE_LEVEL}` },
      { label: 'Tipo', value: 'Estetico' },
      { label: 'Layout', value: nextSpec.name.split(' ')[0] },
    ];
  }

  const quickUpgrades: Array<{
    key: UpgradeKey;
    title: string;
    icon: React.ReactNode;
    levelLabel: string;
    progress: string;
    cost: number | null;
  }> = [
    {
      key: 'carry',
      title: 'Capienza Spalle',
      icon: <Backpack className="h-4 w-4 text-emerald-400" />,
      levelLabel: `Lv.${carryLevel + 1}/${MAX_CARRY_LEVEL + 1}`,
      progress:
        carryLevel < MAX_CARRY_LEVEL
          ? `${CARRY_CAPACITY_LEVELS[carryLevel]} → ${CARRY_CAPACITY_LEVELS[carryLevel + 1]} tronchi`
          : `${CARRY_CAPACITY_LEVELS[carryLevel]} tronchi (MAX)`,
      cost: getNextUpgradeCost('carry', levels),
    },
    {
      key: 'speed',
      title: 'Velocità Passo',
      icon: <Footprints className="h-4 w-4 text-sky-400" />,
      levelLabel: `Lv.${speedLevel}/${MAX_SPEED_LEVEL}`,
      progress:
        speedLevel < MAX_SPEED_LEVEL
          ? `${Math.round(getSpeedMultiplier(speedLevel) * 100)}% → ${Math.round(getSpeedMultiplier(speedLevel + 1) * 100)}%`
          : `${Math.round(getSpeedMultiplier(speedLevel) * 100)}% (MAX)`,
      cost: getNextUpgradeCost('speed', levels),
    },
    {
      key: 'value',
      title: 'Valore Legno',
      icon: <TrendingUp className="h-4 w-4 text-lime-400" />,
      levelLabel: `Lv.${valueLevel}/${MAX_VALUE_LEVEL}`,
      progress:
        valueLevel < MAX_VALUE_LEVEL
          ? `${Math.round(getWoodValueMultiplier(valueLevel) * 100)}% → ${Math.round(getWoodValueMultiplier(valueLevel + 1) * 100)}%`
          : `${Math.round(getWoodValueMultiplier(valueLevel) * 100)}% (MAX)`,
      cost: getNextUpgradeCost('value', levels),
    },
  ];

  const isToolEntry = entry.kind === 'tool' && entry.tier !== undefined;
  const toolSpec = isToolEntry ? TOOL_TIERS[entry.tier! - 1] : null;
  const isOwned = isToolEntry && entry.tier! <= unlockedToolTier;
  const isEquipped = isToolEntry && entry.tier === toolTier;
  const isNextUnlockable = isToolEntry && entry.tier === unlockedToolTier + 1;
  const isFutureLocked = isToolEntry && entry.tier! > unlockedToolTier + 1;
  const canAffordTool = isNextUnlockable && toolSpec !== null && money >= toolSpec.cost;

  const harvesterNextCost =
    harvesterLevel < MAX_HARVESTER_LEVEL ? HARVESTER_SPECS[harvesterLevel].cost : null;
  const truckNextCost = truckLevel < MAX_TRUCK_LEVEL ? TRUCK_SPECS[truckLevel].cost : null;
  const droneNextCost = droneCount < MAX_DRONES ? DRONE_COSTS[droneCount] : null;
  const collectorNextCost =
    collectorDroneCount < MAX_COLLECTOR_DRONES ? COLLECTOR_DRONE_COSTS[collectorDroneCount] : null;
  const sawmillStyleNextCost =
    sawmillStyleLevel < MAX_SAWMILL_STYLE_LEVEL
      ? SAWMILL_STYLE_SPECS[sawmillStyleLevel].cost
      : null;
  const fuelStationUnlocked = isCreative || harvesterLevel > 0 || truckLevel > 0;
  const fuelStyleNextCost =
    fuelStationStyleLevel < MAX_FUEL_STATION_STYLE_LEVEL
      ? FUEL_STATION_STYLE_SPECS[fuelStationStyleLevel].cost
      : null;

  const activeModelId: ShowroomModelId =
    entry.kind === 'truck'
      ? (`machine-truck-${Math.min(3, Math.max(1, truckLevel === 0 ? 1 : truckLevel))}` as ShowroomModelId)
      : entry.kind === 'sawmillStyle'
        ? (`style-sawmill-${Math.min(3, Math.max(1, sawmillStyleLevel + 1))}` as ShowroomModelId)
        : entry.kind === 'fuelStationStyle'
          ? (`style-fuel-${Math.min(3, Math.max(1, fuelStationStyleLevel + 1))}` as ShowroomModelId)
          : entry.id;

  const displayTitle =
    entry.kind === 'truck' && truckLevel > 0
      ? getTruckSpec(truckLevel).name
      : entry.kind === 'sawmillStyle' && sawmillStyleLevel < MAX_SAWMILL_STYLE_LEVEL
        ? `Segheria Lv.${sawmillStyleLevel + 1}: ${SAWMILL_STYLE_SPECS[sawmillStyleLevel].name}`
        : entry.kind === 'fuelStationStyle' && fuelStationStyleLevel < MAX_FUEL_STATION_STYLE_LEVEL
          ? `Pompa Lv.${fuelStationStyleLevel + 1}: ${FUEL_STATION_STYLE_SPECS[fuelStationStyleLevel].name}`
          : entry.title;

  const displayDesc =
    entry.kind === 'sawmillStyle' && sawmillStyleLevel < MAX_SAWMILL_STYLE_LEVEL
      ? SAWMILL_STYLE_SPECS[sawmillStyleLevel].shortDesc
      : entry.kind === 'fuelStationStyle' && fuelStationStyleLevel < MAX_FUEL_STATION_STYLE_LEVEL
        ? FUEL_STATION_STYLE_SPECS[fuelStationStyleLevel].shortDesc
        : entry.description;

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-y-auto rounded-3xl border border-white/12 bg-slate-900/95 p-6 text-white shadow-2xl"
      >
        {/* Essential Header */}
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-white">
              Officina &amp; Showroom
            </h2>
            <p className="text-xs text-slate-400">
              Attrezzi, mezzi forestali e potenziamenti rapidi
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3.5 py-1.5 font-mono text-sm font-bold text-amber-300 ring-1 ring-amber-400/30">
              <Coins className="h-4 w-4 text-amber-400" />
              ${formatIt(money)}
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="cursor-pointer rounded-full p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Chiudi"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Clean 2-Column Showroom Section */}
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          {/* Left: 3D Viewport + Minimal Arrows */}
          <div className="relative flex flex-col justify-between lg:col-span-7">
            <div className="relative">
              <ShowroomPreview3D modelId={activeModelId} />

              <button
                type="button"
                onClick={() =>
                  setCarouselIdx((i) => (i - 1 + CAROUSEL_ENTRIES.length) % CAROUSEL_ENTRIES.length)
                }
                className="absolute top-1/2 left-2.5 -translate-y-1/2 cursor-pointer rounded-full bg-slate-950/75 p-2 text-white/90 ring-1 ring-white/15 transition hover:bg-slate-900 hover:text-white active:scale-95"
                aria-label="Precedente"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setCarouselIdx((i) => (i + 1) % CAROUSEL_ENTRIES.length)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-full bg-slate-950/75 p-2 text-white/90 ring-1 ring-white/15 transition hover:bg-slate-900 hover:text-white active:scale-95"
                aria-label="Successivo"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex items-center justify-center gap-1.5">
              {CAROUSEL_ENTRIES.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCarouselIdx(idx)}
                  className={`h-1.5 cursor-pointer rounded-full transition-all ${
                    idx === carouselIdx
                      ? 'w-7 bg-emerald-400'
                      : 'w-1.5 bg-slate-600 hover:bg-slate-400'
                  }`}
                  aria-label={item.title}
                />
              ))}
            </div>
          </div>

          {/* Right: Clean Breathable Item Details */}
          <div
            className={`flex flex-col justify-between rounded-2xl p-1 transition lg:col-span-5 ${
              justBought === entry.id ? 'ring-2 ring-emerald-400/60' : ''
            }`}
          >
            <div>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/8 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                  {entry.kind === 'harvester' ? (
                    <Cpu className="h-3.5 w-3.5 text-amber-400" />
                  ) : entry.kind === 'truck' ? (
                    <Truck className="h-3.5 w-3.5 text-sky-400" />
                  ) : entry.kind === 'drone' ? (
                    <Bot className="h-3.5 w-3.5 text-sky-400" />
                  ) : (
                    <Axe className="h-3.5 w-3.5 text-amber-400" />
                  )}
                  {entry.category}
                </span>

                {isEquipped && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                    In uso
                  </span>
                )}
              </div>

              <h3 className="text-2xl font-extrabold tracking-tight text-white">{displayTitle}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{displayDesc}</p>

              {/* 3 Clean Hairline-Separated Metrics (no nested dark boxes) */}
              <div className="mt-5 grid grid-cols-3 divide-x divide-white/10 border-y border-white/10 py-3">
                {stats.map((st) => (
                  <div key={st.label} className="px-2 text-center first:pl-0 last:pr-0">
                    <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                      {st.label}
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-white">{st.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Single Clear Primary Action */}
            <div className="mt-5 space-y-2">
              {entry.kind === 'harvester' ? (
                <>
                  {harvesterNextCost === null ? (
                    <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-3 text-xs font-bold text-emerald-300">
                      <Check className="h-4 w-4" />
                      Livello Massimo (Cargo 90)
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={money < harvesterNextCost}
                      onClick={() => handleBuy('harvester', entry.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-extrabold transition ${
                        money >= harvesterNextCost
                          ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300 active:scale-[0.98]'
                          : 'cursor-not-allowed bg-white/6 text-slate-500'
                      }`}
                    >
                      <span>
                        {harvesterLevel === 0
                          ? 'Acquista Harvester + Pompa'
                          : `Potenzia a Lv.${harvesterLevel + 1}`}
                      </span>
                      <span className="font-mono text-sm">${formatIt(harvesterNextCost)}</span>
                    </button>
                  )}

                  {harvesterLevel > 0 && (
                    <button
                      type="button"
                      disabled={jerrycans >= MAX_JERRYCANS || money < JERRYCAN_COST}
                      onClick={() => {
                        if (buyJerrycan()) flashPurchase(entry.id);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        jerrycans < MAX_JERRYCANS && money >= JERRYCAN_COST
                          ? 'cursor-pointer bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                          : 'cursor-not-allowed bg-white/5 text-slate-500'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Fuel className="h-3.5 w-3.5 text-rose-400" />
                        Tanica (+{JERRYCAN_FUEL_AMOUNT}%) [{jerrycans}/{MAX_JERRYCANS}]
                      </span>
                      <span className="font-mono">${JERRYCAN_COST}</span>
                    </button>
                  )}
                </>
              ) : entry.kind === 'truck' ? (
                <>
                  {truckNextCost === null ? (
                    <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-3 text-xs font-bold text-emerald-300">
                      <Check className="h-4 w-4" />
                      Camion Pesante Gigante (MAX)
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={money < truckNextCost}
                      onClick={() => handleBuy('truck', entry.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-extrabold transition ${
                        money >= truckNextCost
                          ? 'cursor-pointer bg-sky-400 text-slate-950 hover:bg-sky-300 active:scale-[0.98]'
                          : 'cursor-not-allowed bg-white/6 text-slate-500'
                      }`}
                    >
                      <span>
                        {truckLevel === 0
                          ? `Acquista ${TRUCK_SPECS[0].name} + Pompa`
                          : `Potenzia → ${TRUCK_SPECS[truckLevel].name}`}
                      </span>
                      <span className="font-mono text-sm">${formatIt(truckNextCost)}</span>
                    </button>
                  )}

                  {truckLevel > 0 && (
                    <button
                      type="button"
                      disabled={jerrycans >= MAX_JERRYCANS || money < JERRYCAN_COST}
                      onClick={() => {
                        if (buyJerrycan()) flashPurchase(entry.id);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        jerrycans < MAX_JERRYCANS && money >= JERRYCAN_COST
                          ? 'cursor-pointer bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                          : 'cursor-not-allowed bg-white/5 text-slate-500'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Fuel className="h-3.5 w-3.5 text-rose-400" />
                        Tanica (+{JERRYCAN_FUEL_AMOUNT}L) [{jerrycans}/{MAX_JERRYCANS}]
                      </span>
                      <span className="font-mono">${JERRYCAN_COST}</span>
                    </button>
                  )}
                </>
              ) : entry.kind === 'drone' ? (
                droneNextCost === null ? (
                  <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-3 text-xs font-bold text-emerald-300">
                    <Check className="h-4 w-4" />
                    Squadra Completa (6/6)
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={money < droneNextCost}
                    onClick={() => handleBuy('drone', entry.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-extrabold transition ${
                      money >= droneNextCost
                        ? 'cursor-pointer bg-sky-400 text-slate-950 hover:bg-sky-300 active:scale-[0.98]'
                        : 'cursor-not-allowed bg-white/6 text-slate-500'
                    }`}
                  >
                    <span>Schiera Drone #{droneCount + 1}</span>
                    <span className="font-mono text-sm">${formatIt(droneNextCost)}</span>
                  </button>
                )
              ) : entry.kind === 'collectorDrone' ? (
                collectorNextCost === null ? (
                  <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-3 text-xs font-bold text-emerald-300">
                    <Check className="h-4 w-4" />
                    Flotta Raccoglitori Completa ({MAX_COLLECTOR_DRONES}/{MAX_COLLECTOR_DRONES})
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!isCreative && money < collectorNextCost}
                    onClick={() => handleBuy('collectorDrone', entry.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-extrabold transition ${
                      isCreative || money >= collectorNextCost
                        ? 'cursor-pointer bg-cyan-400 text-slate-950 hover:bg-cyan-300 active:scale-[0.98]'
                        : 'cursor-not-allowed bg-white/6 text-slate-500'
                    }`}
                  >
                    <span>Schiera Drone Raccoglitore #{collectorDroneCount + 1}</span>
                    <span className="font-mono text-sm">
                      {isCreative ? 'GRATIS' : `$${formatIt(collectorNextCost)}`}
                    </span>
                  </button>
                )
              ) : entry.kind === 'sawmillStyle' ? (
                sawmillStyleNextCost === null ? (
                  <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-3 text-xs font-bold text-emerald-300">
                    <Check className="h-4 w-4" />
                    Segheria Estetica al Massimo (Lv.{MAX_SAWMILL_STYLE_LEVEL})
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!isCreative && money < sawmillStyleNextCost}
                    onClick={() => handleBuy('sawmillStyle', entry.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-extrabold transition ${
                      isCreative || money >= sawmillStyleNextCost
                        ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300 active:scale-[0.98]'
                        : 'cursor-not-allowed bg-white/6 text-slate-500'
                    }`}
                  >
                    <span>Potenzia Estetica Segheria (Lv.{sawmillStyleLevel + 1})</span>
                    <span className="font-mono text-sm">
                      {isCreative ? 'GRATIS' : `$${formatIt(sawmillStyleNextCost)}`}
                    </span>
                  </button>
                )
              ) : entry.kind === 'fuelStationStyle' ? (
                !fuelStationUnlocked ? (
                  <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/5 py-3 text-xs font-semibold text-slate-400">
                    <Lock className="h-3.5 w-3.5" />
                    Richiede Stazione Carburante Operativa
                  </div>
                ) : fuelStyleNextCost === null ? (
                  <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-3 text-xs font-bold text-emerald-300">
                    <Check className="h-4 w-4" />
                    Stazione Carburante al Massimo (Lv.{MAX_FUEL_STATION_STYLE_LEVEL})
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!isCreative && money < fuelStyleNextCost}
                    onClick={() => handleBuy('fuelStationStyle', entry.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-extrabold transition ${
                      isCreative || money >= fuelStyleNextCost
                        ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300 active:scale-[0.98]'
                        : 'cursor-not-allowed bg-white/6 text-slate-500'
                    }`}
                  >
                    <span>Potenzia Estetica Pompa (Lv.{fuelStationStyleLevel + 1})</span>
                    <span className="font-mono text-sm">
                      {isCreative ? 'GRATIS' : `$${formatIt(fuelStyleNextCost)}`}
                    </span>
                  </button>
                )
              ) : isEquipped ? (
                <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 py-3 text-xs font-bold text-emerald-300">
                  <Check className="h-4 w-4" />
                  Equipaggiato
                </div>
              ) : isOwned || (isCreative && isToolEntry) ? (
                <button
                  type="button"
                  onClick={() => {
                    equipToolTier(entry.tier!);
                    flashPurchase(entry.id);
                  }}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-400 py-3 text-xs font-extrabold text-slate-950 transition hover:bg-sky-300 active:scale-[0.98]"
                >
                  <Sparkles className="h-4 w-4" />
                  {isCreative && !isOwned ? 'Sblocca & Equipaggia (GRATIS)' : 'Equipaggia'}
                </button>
              ) : isNextUnlockable && toolSpec !== null ? (
                <button
                  type="button"
                  disabled={!canAffordTool}
                  onClick={() => handleBuy('tool', entry.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-xs font-extrabold transition ${
                    canAffordTool
                      ? 'cursor-pointer bg-emerald-400 text-slate-950 hover:bg-emerald-300 active:scale-[0.98]'
                      : 'cursor-not-allowed bg-white/6 text-slate-500'
                  }`}
                >
                  <span>Acquista &amp; Equipaggia</span>
                  <span className="font-mono text-sm">${formatIt(toolSpec.cost)}</span>
                </button>
              ) : isFutureLocked ? (
                <div className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/5 py-3 text-xs font-semibold text-slate-400">
                  <Lock className="h-3.5 w-3.5" />
                  Richiede Tier {entry.tier! - 1}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Sleek Bottom Row: 3 Flat Quick Upgrades */}
        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-white/10 pt-5 sm:grid-cols-3">
          {quickUpgrades.map((up) => {
            const cost = up.cost;
            const canAfford = cost !== null && money >= cost;
            const flashed = justBought === up.key;

            return (
              <div
                key={up.key}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                  flashed
                    ? 'border-emerald-400 bg-emerald-500/15'
                    : 'border-white/10 bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {up.icon}
                    <span className="text-xs font-bold text-white">{up.title}</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-slate-400">
                    {up.levelLabel}
                  </span>
                </div>

                <div className="mt-2 font-mono text-xs font-semibold text-emerald-300">
                  {up.progress}
                </div>

                <div className="mt-3">
                  {cost === null ? (
                    <div className="w-full rounded-full bg-emerald-500/15 py-1.5 text-center text-[11px] font-bold text-emerald-300">
                      MAX
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => handleBuy(up.key, up.key)}
                      className={`flex w-full items-center justify-between rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        canAfford
                          ? 'cursor-pointer bg-emerald-400 text-slate-950 hover:bg-emerald-300 active:scale-[0.98]'
                          : 'cursor-not-allowed bg-white/8 text-slate-500'
                      }`}
                    >
                      <span>Potenzia</span>
                      <span className="font-mono">${formatIt(cost)}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
