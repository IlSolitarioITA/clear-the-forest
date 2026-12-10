import { useEffect, useState } from 'react';
import {
  Axe,
  Backpack,
  Bot,
  CheckCircle2,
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
  Wrench,
  X,
} from 'lucide-react';
import { JERRYCAN_COST, JERRYCAN_FUEL_AMOUNT, MAX_JERRYCANS } from '../config/constants';
import {
  CARRY_CAPACITY_LEVELS,
  DRONE_COSTS,
  getHarvesterSpec,
  getNextUpgradeCost,
  getSpeedMultiplier,
  getTruckSpec,
  getWoodValueMultiplier,
  HARVESTER_SPECS,
  MAX_CARRY_LEVEL,
  MAX_DRONES,
  MAX_HARVESTER_LEVEL,
  MAX_SPEED_LEVEL,
  MAX_TRUCK_LEVEL,
  MAX_VALUE_LEVEL,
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
  kind: 'tool' | 'harvester' | 'truck' | 'drone';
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
    category: t.isChainsaw ? `Motosega • Tier ${t.tier}` : `Ascia • Tier ${t.tier}`,
    description: t.shortDesc,
  })),
  {
    id: 'machine-truck-1',
    kind: 'truck',
    title: 'Flotta Camion Forestali',
    category: 'Trasporto Pesante • 3 Tier',
    description:
      'Camion guidabile (premi F vicino al mezzo): raccoglie tronchi a terra rispettando il peso per specie (Pino 1, Quercia 2, Sequoia 4) e ignora i ceppi.',
  },
  {
    id: 'machine-harvester',
    kind: 'harvester',
    title: 'Harvester Forestale X1',
    category: 'Macchina Guidabile',
    description:
      'Abbattitrice cingolata con lama frontale multi-albero e carburante (Pompa / Tanica): tritura gli alberi a contatto e trasporta fino a 90 tronchi.',
  },
  {
    id: 'machine-drone',
    kind: 'drone',
    title: 'Drone Taglialegna AI',
    category: 'Automazione • Squadra Droni',
    description:
      'Vola autonomamente nella foresta, abbatte gli alberi vivi più vicini e consegna i tronchi alla Piazzola Scarico Legna generando $ continui.',
  },
];

export function UpgradeModal() {
  const open = useGameStore((s) => s.upgradeModalOpen);
  const setOpen = useGameStore((s) => s.setUpgradeModalOpen);
  const money = useGameStore((s) => s.money);
  const carryLevel = useGameStore((s) => s.carryLevel);
  const toolTier = useGameStore((s) => s.toolTier);
  const unlockedToolTier = useGameStore((s) => s.unlockedToolTier);
  const speedLevel = useGameStore((s) => s.speedLevel);
  const valueLevel = useGameStore((s) => s.valueLevel);
  const harvesterLevel = useGameStore((s) => s.harvesterLevel);
  const truckLevel = useGameStore((s) => s.truckLevel);
  const jerrycans = useGameStore((s) => s.jerrycans);
  const droneCount = useGameStore((s) => s.droneCount);
  const buyUpgrade = useGameStore((s) => s.buyUpgrade);
  const buyJerrycan = useGameStore((s) => s.buyJerrycan);
  const equipToolTier = useGameStore((s) => s.equipToolTier);

  const [carouselIdx, setCarouselIdx] = useState(0);
  const [justBought, setJustBought] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCarouselIdx(Math.max(0, Math.min(CAROUSEL_ENTRIES.length - 1, toolTier - 1)));
    }
  }, [open, toolTier]);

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
  };

  const flashPurchase = (id: string) => {
    setJustBought(id);
    window.setTimeout(() => {
      setJustBought((prev) => (prev === id ? null : prev));
    }, 650);
  };

  const handleBuy = (key: UpgradeKey, flashId: string) => {
    if (buyUpgrade(key)) {
      flashPurchase(flashId);
    }
  };

  // Compute dynamic stats for selected carousel item
  let stats: Array<{ label: string; value: string }> = [];
  if (entry.kind === 'tool' && entry.tier !== undefined) {
    const spec = TOOL_TIERS[entry.tier - 1];
    stats = [
      { label: 'Danno', value: `${spec.damage} HP` },
      { label: 'Cadenza', value: `${(1 / spec.cooldown).toFixed(1)}/s` },
      { label: 'Raggio', value: `${spec.range.toFixed(1)} m` },
    ];
  } else if (entry.kind === 'truck') {
    const previewTier = Math.min(MAX_TRUCK_LEVEL, Math.max(1, truckLevel === 0 ? 1 : truckLevel));
    const activeSpec = getTruckSpec(previewTier);
    stats = [
      { label: 'Tier', value: `${truckLevel} / ${MAX_TRUCK_LEVEL}` },
      { label: 'Portata', value: `${activeSpec.maxWeight} peso` },
      { label: 'Velocità', value: `${activeSpec.driveSpeed} m/s` },
    ];
  } else if (entry.kind === 'harvester') {
    const activeSpec =
      harvesterLevel > 0 ? getHarvesterSpec(harvesterLevel) : HARVESTER_SPECS[0];
    stats = [
      { label: 'Livello', value: `${harvesterLevel} / ${MAX_HARVESTER_LEVEL}` },
      { label: 'Cargo', value: `${activeSpec.cargoCapacity} tronchi` },
      { label: 'Taglio', value: `${activeSpec.cutDamage} dmg` },
    ];
  } else if (entry.kind === 'drone') {
    stats = [
      { label: 'Unità Attive', value: `${droneCount} / ${MAX_DRONES}` },
      { label: 'Modalità', value: 'Autonoma 24/7' },
      { label: 'Scarico', value: 'Auto $' },
    ];
  }

  const characterUpgrades: Array<{
    key: UpgradeKey;
    title: string;
    icon: React.ReactNode;
    levelLabel: string;
    effectText: string;
    cost: number | null;
  }> = [
    {
      key: 'carry',
      title: 'Capienza Spalle',
      icon: <Backpack className="h-4 w-4 text-emerald-400" />,
      levelLabel: `Lv. ${carryLevel + 1}/${MAX_CARRY_LEVEL + 1}`,
      effectText:
        carryLevel < MAX_CARRY_LEVEL
          ? `${CARRY_CAPACITY_LEVELS[carryLevel]} → ${CARRY_CAPACITY_LEVELS[carryLevel + 1]} tronchi`
          : `${CARRY_CAPACITY_LEVELS[carryLevel]} tronchi (MAX)`,
      cost: getNextUpgradeCost('carry', levels),
    },
    {
      key: 'speed',
      title: 'Velocità Passo',
      icon: <Footprints className="h-4 w-4 text-sky-400" />,
      levelLabel: `Lv. ${speedLevel}/${MAX_SPEED_LEVEL}`,
      effectText:
        speedLevel < MAX_SPEED_LEVEL
          ? `${Math.round(getSpeedMultiplier(speedLevel) * 100)}% → ${Math.round(getSpeedMultiplier(speedLevel + 1) * 100)}%`
          : `${Math.round(getSpeedMultiplier(speedLevel) * 100)}% (MAX)`,
      cost: getNextUpgradeCost('speed', levels),
    },
    {
      key: 'value',
      title: 'Valore Legno',
      icon: <TrendingUp className="h-4 w-4 text-lime-400" />,
      levelLabel: `Lv. ${valueLevel}/${MAX_VALUE_LEVEL}`,
      effectText:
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

  const activeModelId: ShowroomModelId =
    entry.kind === 'truck'
      ? (`machine-truck-${Math.min(3, Math.max(1, truckLevel === 0 ? 1 : truckLevel))}` as ShowroomModelId)
      : entry.id;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-y-auto rounded-2xl border border-emerald-400/25 bg-slate-900/95 p-5 text-white shadow-2xl sm:p-6">
        {/* Header */}
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-400 ring-1 ring-emerald-400/30">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">Officina &amp; Showroom Upgrade</h2>
              <p className="text-xs text-slate-400">
                Attrezzi evoluti, Harvester guidabile e squadra Droni Taglialegna AI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-slate-800/90 px-3.5 py-1.5 font-mono text-sm font-bold text-amber-300">
              <Coins className="h-4 w-4 text-amber-400" />
              ${formatIt(money)}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Chiudi"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Top Section: Interactive 3D Carousel Showroom */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="relative lg:col-span-7">
            <ShowroomPreview3D modelId={activeModelId} />

            <button
              type="button"
              onClick={() =>
                setCarouselIdx((i) => (i - 1 + CAROUSEL_ENTRIES.length) % CAROUSEL_ENTRIES.length)
              }
              className="absolute top-1/2 left-2.5 -translate-y-1/2 cursor-pointer rounded-full border border-white/15 bg-slate-950/80 p-2 text-white shadow-lg backdrop-blur-sm transition hover:border-emerald-400/60 hover:bg-slate-900 active:scale-95"
              aria-label="Precedente"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCarouselIdx((i) => (i + 1) % CAROUSEL_ENTRIES.length)}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-full border border-white/15 bg-slate-950/80 p-2 text-white shadow-lg backdrop-blur-sm transition hover:border-emerald-400/60 hover:bg-slate-900 active:scale-95"
              aria-label="Successivo"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <div className="mt-2.5 flex items-center justify-center gap-1.5">
              {CAROUSEL_ENTRIES.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCarouselIdx(idx)}
                  className={`h-2 cursor-pointer rounded-full transition-all ${
                    idx === carouselIdx
                      ? 'w-7 bg-emerald-400'
                      : 'w-2 bg-slate-600 hover:bg-slate-400'
                  }`}
                  aria-label={item.title}
                />
              ))}
            </div>
          </div>

          {/* Right 5 cols: Details & Purchase Action */}
          <div
            className={`flex flex-col justify-between rounded-xl border p-4 transition lg:col-span-5 ${
              justBought === entry.id
                ? 'border-emerald-400 bg-emerald-950/35'
                : 'border-white/10 bg-slate-800/55'
            }`}
          >
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-white/10">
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
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                    Equipaggiato
                  </span>
                )}
              </div>

              <h3 className="text-lg font-extrabold tracking-tight text-white">
                {entry.kind === 'truck' && truckLevel > 0
                  ? getTruckSpec(truckLevel).name
                  : entry.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{entry.description}</p>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {stats.map((st) => (
                  <div
                    key={st.label}
                    className="rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-2 text-center"
                  >
                    <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                      {st.label}
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-bold text-white">{st.value}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
              {entry.kind === 'harvester' ? (
                <>
                  {harvesterNextCost === null ? (
                    <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 py-2.5 text-xs font-bold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Harvester Livello Massimo (Cargo 90)
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={money < harvesterNextCost}
                      onClick={() => handleBuy('harvester', entry.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                        money >= harvesterNextCost
                          ? 'cursor-pointer bg-amber-400 text-slate-950 hover:bg-amber-300 active:scale-[0.98]'
                          : 'cursor-not-allowed border border-white/10 bg-slate-900/80 text-slate-500'
                      }`}
                    >
                      <span>
                        {harvesterLevel === 0
                          ? 'Acquista Harvester + Sblocca Pompa'
                          : `Potenzia Harvester → Lv. ${harvesterLevel + 1}`}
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
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        jerrycans < MAX_JERRYCANS && money >= JERRYCAN_COST
                          ? 'cursor-pointer border-rose-400/45 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25 active:scale-[0.98]'
                          : 'cursor-not-allowed border-white/10 bg-slate-900/60 text-slate-500'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Fuel className="h-3.5 w-3.5 text-rose-400" />
                        Tanica Portatile (+{JERRYCAN_FUEL_AMOUNT}%) [{jerrycans}/{MAX_JERRYCANS}]
                      </span>
                      <span className="font-mono">${JERRYCAN_COST}</span>
                    </button>
                  )}
                </>
              ) : entry.kind === 'truck' ? (
                truckNextCost === null ? (
                  <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 py-2.5 text-xs font-bold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Camion Pesante Gigante (180 peso — MAX)
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={money < truckNextCost}
                    onClick={() => handleBuy('truck', entry.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                      money >= truckNextCost
                        ? 'cursor-pointer bg-sky-400 text-slate-950 hover:bg-sky-300 active:scale-[0.98]'
                        : 'cursor-not-allowed border border-white/10 bg-slate-900/80 text-slate-500'
                    }`}
                  >
                    <span>
                      {truckLevel === 0
                        ? `Acquista ${TRUCK_SPECS[0].name}`
                        : `Potenzia → ${TRUCK_SPECS[truckLevel].name}`}
                    </span>
                    <span className="font-mono text-sm">${formatIt(truckNextCost)}</span>
                  </button>
                )
              ) : entry.kind === 'drone' ? (
                droneNextCost === null ? (
                  <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 py-2.5 text-xs font-bold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Squadra Completa (6 / 6 Droni)
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={money < droneNextCost}
                    onClick={() => handleBuy('drone', entry.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                      money >= droneNextCost
                        ? 'cursor-pointer bg-sky-400 text-slate-950 hover:bg-sky-300 active:scale-[0.98]'
                        : 'cursor-not-allowed border border-white/10 bg-slate-900/80 text-slate-500'
                    }`}
                  >
                    <span>Schiera Drone #{droneCount + 1}</span>
                    <span className="font-mono text-sm">${formatIt(droneNextCost)}</span>
                  </button>
                )
              ) : isEquipped ? (
                <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 py-2.5 text-xs font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  In Uso
                </div>
              ) : isOwned ? (
                <button
                  type="button"
                  onClick={() => equipToolTier(entry.tier!)}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400 active:scale-[0.98]"
                >
                  <Sparkles className="h-4 w-4" />
                  Equipaggia {entry.title}
                </button>
              ) : isNextUnlockable && toolSpec !== null ? (
                <button
                  type="button"
                  disabled={!canAffordTool}
                  onClick={() => handleBuy('tool', entry.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                    canAffordTool
                      ? 'cursor-pointer bg-emerald-500 text-slate-950 hover:bg-emerald-400 active:scale-[0.98]'
                      : 'cursor-not-allowed border border-white/10 bg-slate-900/80 text-slate-500'
                  }`}
                >
                  <span>Acquista &amp; Equipaggia</span>
                  <span className="font-mono text-sm">${formatIt(toolSpec.cost)}</span>
                </button>
              ) : isFutureLocked ? (
                <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-slate-950/70 py-2.5 text-xs font-semibold text-slate-400">
                  <Lock className="h-3.5 w-3.5" />
                  Sblocca prima il Tier {entry.tier! - 1}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Bottom Section: Character & Economy Upgrades */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Potenziamenti Boscaiolo &amp; Segheria
            </span>
            <span className="text-[11px] text-slate-500">
              Usa <kbd className="rounded bg-slate-800 px-1 font-mono text-slate-300">◀</kbd>{' '}
              <kbd className="rounded bg-slate-800 px-1 font-mono text-slate-300">▶</kbd> per sfogliare Attrezzi, Harvester e Droni
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {characterUpgrades.map((up) => {
              const cost = up.cost;
              const canAfford = cost !== null && money >= cost;
              const flashed = justBought === up.key;

              return (
                <div
                  key={up.key}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                    flashed
                      ? 'border-emerald-400 bg-emerald-950/40'
                      : 'border-white/10 bg-slate-800/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="rounded-lg bg-slate-950/80 p-1.5">{up.icon}</div>
                      <span className="text-xs font-bold text-white">{up.title}</span>
                    </div>
                    <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                      {up.levelLabel}
                    </span>
                  </div>

                  <div className="mt-2 rounded-lg bg-slate-950/60 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-200">
                    {up.effectText}
                  </div>

                  <div className="mt-2.5">
                    {cost === null ? (
                      <div className="flex w-full items-center justify-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 py-1.5 text-[11px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        MAX
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => handleBuy(up.key, up.key)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          canAfford
                            ? 'cursor-pointer bg-emerald-500 text-slate-950 hover:bg-emerald-400 active:scale-[0.98]'
                            : 'cursor-not-allowed border border-white/10 bg-slate-900/70 text-slate-500'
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
    </div>
  );
}
