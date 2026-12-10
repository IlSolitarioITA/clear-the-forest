import { Backpack, Coins, Gauge, Settings, Trees } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

function formatItalianInt(n: number): string {
  return n.toLocaleString('it-IT');
}

export function GameHUD() {
  const money = useGameStore((s) => s.money);
  const shoulderLogs = useGameStore((s) => s.shoulderLogs);
  const shoulderCapacity = useGameStore((s) => s.shoulderCapacity);
  const felledCount = useGameStore((s) => s.felledCount);
  const totalTrees = useGameStore((s) => s.totalTrees);
  const fps = useGameStore((s) => s.fps);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);

  const percent = totalTrees > 0 ? (felledCount / totalTrees) * 100 : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4">
      {/* Top Bar: Left stats | Center Global Progress | Right FPS & Graphics Settings */}
      <div className="flex items-start justify-between gap-4">
        {/* Left: Money & Shoulder Capacity */}
        <div className="pointer-events-auto flex items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/75 px-3.5 py-2 shadow-lg backdrop-blur-md">
            <Coins className="h-4 w-4 text-amber-400" />
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Soldi
            </span>
            <span className="font-mono text-base font-bold text-amber-300">
              ${formatItalianInt(money)}
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/75 px-3.5 py-2 shadow-lg backdrop-blur-md">
            <Backpack className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Spalle
            </span>
            <span className="font-mono text-base font-bold text-white">
              {shoulderLogs} / {shoulderCapacity}
            </span>
          </div>
        </div>

        {/* Center: Viral Global Forest Deforestation Progress Bar */}
        <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-emerald-400/25 bg-slate-950/80 px-5 py-3 shadow-2xl backdrop-blur-md">
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Trees className="h-5 w-5 text-emerald-400" />
              <span className="text-sm font-bold tracking-wide text-white sm:text-base">
                Foresta Disboscata:{' '}
                <span className="font-mono text-emerald-400">{percent.toFixed(2)}%</span>
              </span>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-300 sm:text-sm">
              ({formatItalianInt(felledCount)} / {formatItalianInt(totalTrees)} alberi)
            </span>
          </div>

          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800/90 ring-1 ring-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-lime-400 to-amber-400 transition-[width] duration-300"
              style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
            />
          </div>
        </div>

        {/* Right: Live FPS & PC Graphics Settings Button */}
        <div className="pointer-events-auto flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/75 px-3 py-2 shadow-lg backdrop-blur-md">
            <Gauge className="h-4 w-4 text-sky-400" />
            <span
              className={`font-mono text-sm font-bold ${
                fps >= 55 ? 'text-emerald-400' : fps >= 35 ? 'text-amber-400' : 'text-rose-400'
              }`}
            >
              {fps} FPS
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2 text-sm font-semibold text-white shadow-lg backdrop-blur-md transition hover:border-emerald-400/50 hover:bg-slate-900/90 active:scale-[0.98]"
            title="Impostazioni Grafiche PC"
          >
            <Settings className="h-4 w-4 text-slate-200" />
            <span className="hidden md:inline">Grafica PC</span>
          </button>
        </div>
      </div>

      {/* Bottom Hint: Provisional Orbital Camera Controls */}
      <div className="flex items-end justify-between">
        <div className="rounded-xl border border-white/10 bg-slate-950/65 px-3.5 py-2 text-xs text-slate-300 backdrop-blur-md">
          <span className="font-semibold text-emerald-400">Esplorazione Foresta (10.000 alberi)</span>
          <span className="mx-2 text-slate-600">•</span>
          <span>Click Sx: Ruota</span>
          <span className="mx-1.5 text-slate-600">|</span>
          <span>Click Dx: Sposta</span>
          <span className="mx-1.5 text-slate-600">|</span>
          <span>Rotella: Zoom</span>
        </div>
      </div>
    </div>
  );
}
