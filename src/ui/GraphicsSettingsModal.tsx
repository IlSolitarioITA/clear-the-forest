import { Gauge, Monitor, X } from 'lucide-react';
import { type ShadowQuality } from '../config/constants';
import { useGameStore } from '../store/gameStore';

const RENDER_SCALES = [
  { value: 0.75, label: '75%' },
  { value: 1.0, label: '100%' },
  { value: 1.25, label: '125%' },
  { value: 1.5, label: '150%' },
];

const SHADOW_OPTIONS: Array<{ value: ShadowQuality; label: string }> = [
  { value: 'off', label: 'Off' },
  { value: 'medium', label: 'Medie (1K)' },
  { value: 'high', label: 'Alte (2K)' },
  { value: 'ultra', label: 'Ultra (4K)' },
];

export function GraphicsSettingsModal() {
  const settingsOpen = useGameStore((s) => s.settingsOpen);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const graphics = useGameStore((s) => s.graphics);
  const updateGraphics = useGameStore((s) => s.updateGraphics);
  const fps = useGameStore((s) => s.fps);

  if (!settingsOpen) return null;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900/95 p-6 text-white shadow-2xl">
        {/* Header */}
        <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Monitor className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-bold tracking-tight">Impostazioni Grafiche PC</h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-mono font-bold text-emerald-400">
              <Gauge className="h-3.5 w-3.5 text-sky-400" />
              {fps} FPS
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Chiudi"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-5">
          {/* Render Scale */}
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-200">Render Scale (Risoluzione)</span>
              <span className="font-mono text-xs text-emerald-400">
                {Math.round(graphics.renderScale * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {RENDER_SCALES.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateGraphics({ renderScale: opt.value })}
                  className={`cursor-pointer rounded-lg border py-1.5 text-xs font-semibold transition ${
                    graphics.renderScale === opt.value
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                      : 'border-white/10 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Shadows */}
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-200">Qualità Ombre (±48m Dinamiche)</span>
              <span className="font-mono text-xs text-emerald-400 uppercase">
                {graphics.shadowQuality}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {SHADOW_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateGraphics({ shadowQuality: opt.value })}
                  className={`cursor-pointer rounded-lg border py-1.5 text-xs font-semibold transition ${
                    graphics.shadowQuality === opt.value
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                      : 'border-white/10 bg-slate-800/70 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Ambient Occlusion (N8AO) */}
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-800/50 px-4 py-3">
            <div>
              <div className="text-sm font-medium text-slate-100">Ambient Occlusion (N8AO)</div>
              <div className="text-xs text-slate-400">
                Ombreggiatura di contatto ad alta fedeltà su alberi e segheria
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateGraphics({ aoEnabled: !graphics.aoEnabled })}
              className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition ${
                graphics.aoEnabled ? 'bg-emerald-500' : 'bg-slate-600'
              }`}
              role="switch"
              aria-checked={graphics.aoEnabled}
            >
              <span
                className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition ${
                  graphics.aoEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Render / Fog Distance */}
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-200">Distanza Render / Nebbia</span>
              <span className="font-mono text-xs text-emerald-400">{graphics.fogDistance} m</span>
            </div>
            <input
              type="range"
              min={180}
              max={520}
              step={20}
              value={graphics.fogDistance}
              onChange={(e) => updateGraphics({ fogDistance: Number(e.target.value) })}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-700 accent-emerald-400"
            />
            <div className="mt-1 flex justify-between text-[11px] text-slate-400">
              <span>180m (Fitta)</span>
              <span>320m (Bilanciata)</span>
              <span>520m (Orizzonte)</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-6 flex justify-end border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="cursor-pointer rounded-xl bg-emerald-500 px-5 py-2 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.98]"
          >
            Applica e Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}
