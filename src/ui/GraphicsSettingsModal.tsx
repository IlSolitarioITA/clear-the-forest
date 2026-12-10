import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Gauge,
  Home,
  Keyboard,
  Monitor,
  Mountain,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { type ShadowQuality } from '../config/constants';
import { isCreativeTestActive } from '../config/devFlags';
import {
  formatKeyCode,
  KEY_ACTION_LIST,
  type KeyAction,
} from '../config/keybindings';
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
  const setLegalModalOpen = useGameStore((s) => s.setLegalModalOpen);
  const graphics = useGameStore((s) => s.graphics);
  const updateGraphics = useGameStore((s) => s.updateGraphics);
  const audioVolume = useGameStore((s) => s.audioVolume);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const showFps = useGameStore((s) => s.showFps);
  const toggleShowFps = useGameStore((s) => s.toggleShowFps);
  const setAudioVolume = useGameStore((s) => s.setAudioVolume);
  const toggleAudioMuted = useGameStore((s) => s.toggleAudioMuted);
  const saveGame = useGameStore((s) => s.saveGame);
  const exportSave = useGameStore((s) => s.exportSave);
  const importSaveJson = useGameStore((s) => s.importSaveJson);
  const resetGame = useGameStore((s) => s.resetGame);
  const returnToHome = useGameStore((s) => s.returnToHome);
  const gameMode = useGameStore((s) => s.gameMode);
  const playerLocation = useGameStore((s) => s.playerLocation);
  const endingCompleted = useGameStore((s) => s.endingCompleted);
  const devForceVictoryReady = useGameStore((s) => s.devForceVictoryReady);
  const teleportToCabin = useGameStore((s) => s.teleportToCabin);
  const teleportToValley = useGameStore((s) => s.teleportToValley);
  const keybindings = useGameStore((s) => s.keybindings);
  const isCreative = isCreativeTestActive(gameMode);
  const setKeybinding = useGameStore((s) => s.setKeybinding);
  const resetKeybindings = useGameStore((s) => s.resetKeybindings);
  const fps = useGameStore((s) => s.fps);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'graphics' | 'controls'>('graphics');
  const [listeningAction, setListeningAction] = useState<KeyAction | null>(null);
  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [savedFlag, setSavedFlag] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (!listeningAction) return;
    const onCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningAction(null);
        return;
      }
      setKeybinding(listeningAction, e.code);
      setListeningAction(null);
    };
    window.addEventListener('keydown', onCaptureKey, { capture: true });
    return () => window.removeEventListener('keydown', onCaptureKey, { capture: true });
  }, [listeningAction, setKeybinding]);

  if (!settingsOpen) return null;

  const closeModal = () => {
    setResetStep(0);
    setListeningAction(null);
    setImportError(null);
    setSettingsOpen(false);
  };

  const handleSave = () => {
    if (saveGame()) {
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 1500);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = importSaveJson(text);
      if (!res.ok) {
        setImportError(res.error ?? 'File di salvataggio non valido.');
      }
    };
    reader.onerror = () => setImportError('Errore di lettura del file selezionato.');
    reader.readAsText(file);
  };

  return (
    <div
      onClick={closeModal}
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-slate-900/95 p-6 text-white shadow-2xl"
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            {activeTab === 'graphics' ? (
              <Monitor className="h-5 w-5 text-emerald-400" />
            ) : (
              <Keyboard className="h-5 w-5 text-emerald-400" />
            )}
            <h2 className="text-lg font-bold tracking-tight">Impostazioni &amp; Comandi</h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 font-mono text-xs font-bold text-emerald-400">
              <Gauge className="h-3.5 w-3.5 text-sky-400" />
              {fps} FPS
            </div>
            <button
              type="button"
              onClick={closeModal}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Chiudi"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tab Switcher: Grafica & Dati | Comandi & Tasti */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-950/80 p-1 ring-1 ring-white/10">
          <button
            type="button"
            onClick={() => {
              setListeningAction(null);
              setActiveTab('graphics');
            }}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
              activeTab === 'graphics'
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            Grafica, Audio &amp; Dati
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('controls')}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
              activeTab === 'controls'
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            Comandi &amp; Tasti
          </button>
        </div>

        {activeTab === 'controls' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-800/50 px-3.5 py-2.5 text-xs text-slate-300">
              <span>
                Clicca un comando e premi un nuovo tasto per rimapparlo (
                <span className="font-mono text-white">ESC</span> annulla).
              </span>
              <button
                type="button"
                onClick={() => {
                  setListeningAction(null);
                  resetKeybindings();
                }}
                className="ml-2 flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-slate-700 px-2.5 py-1.5 text-[11px] font-bold text-slate-100 transition hover:bg-slate-600"
              >
                <RotateCcw className="h-3 w-3" />
                Predefiniti
              </button>
            </div>

            {/* Fixed Mouse Action Reference */}
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2 text-xs">
              <div>
                <div className="font-semibold text-white">Taglio / Versa Tanica</div>
                <div className="text-[11px] text-slate-400">
                  Colpisci alberi (Slot 1) o versa benzina dalla tanica (Slot 2)
                </div>
              </div>
              <kbd className="rounded-lg border border-white/15 bg-slate-800 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                Click Sx
              </kbd>
            </div>

            {/* Remappable Keybindings List */}
            <div className="max-h-[44vh] space-y-1.5 overflow-y-auto pr-1">
              {KEY_ACTION_LIST.map((meta) => {
                const isListening = listeningAction === meta.action;
                return (
                  <div
                    key={meta.action}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2 text-xs transition ${
                      isListening
                        ? 'border-emerald-400/70 bg-emerald-950/50'
                        : 'border-white/10 bg-slate-800/45 hover:bg-slate-800/75'
                    }`}
                  >
                    <div className="min-w-0 pr-3">
                      <div className="font-semibold text-slate-100">{meta.label}</div>
                      <div className="truncate text-[11px] text-slate-400">{meta.desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setListeningAction(isListening ? null : meta.action)
                      }
                      className={`min-w-20 shrink-0 cursor-pointer rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold transition ${
                        isListening
                          ? 'animate-pulse border-emerald-400 bg-emerald-500/25 text-emerald-200'
                          : 'border-white/15 bg-slate-900 text-emerald-300 hover:border-emerald-400/50'
                      }`}
                    >
                      {isListening ? 'Premi tasto...' : formatKeyCode(keybindings[meta.action])}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
        <div className="space-y-4">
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
              <span className="font-mono text-xs uppercase text-emerald-400">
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
                Ombreggiatura di contatto su alberi, segheria e Harvester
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

          {/* Show FPS Toggle in HUD */}
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-800/50 px-4 py-3">
            <div>
              <div className="text-sm font-medium text-slate-100">Mostra Contatore FPS in HUD</div>
              <div className="text-xs text-slate-400">
                Visualizza gli FPS live nell&apos;angolo in alto a destra durante la partita
              </div>
            </div>
            <button
              type="button"
              onClick={toggleShowFps}
              className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition ${
                showFps ? 'bg-emerald-500' : 'bg-slate-600'
              }`}
              role="switch"
              aria-checked={showFps}
            >
              <span
                className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition ${
                  showFps ? 'translate-x-5.5' : 'translate-x-0.5'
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
          </div>

          {/* Audio Volume & Mute */}
          <div className="rounded-xl border border-white/10 bg-slate-800/50 p-3.5">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-200">Volume Audio (Web Audio)</span>
              <button
                type="button"
                onClick={toggleAudioMuted}
                className="flex cursor-pointer items-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                {audioMuted ? (
                  <>
                    <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                    Muto
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                    {Math.round(audioVolume * 100)}%
                  </>
                )}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audioMuted ? 0 : audioVolume}
              onChange={(e) => {
                if (audioMuted) toggleAudioMuted();
                setAudioVolume(Number(e.target.value));
              }}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-700 accent-emerald-400"
            />
          </div>

          {/* Local Save, Export/Import JSON & Double-Confirm Reset */}
          <div className="space-y-2.5 rounded-xl border border-white/10 bg-slate-800/50 p-3.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Salvataggio Locale &amp; Backup (Auto-save 20s)
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleSave}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-emerald-500/20 px-2.5 py-2 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/35 transition hover:bg-emerald-500/30"
              >
                <Save className="h-3.5 w-3.5" />
                {savedFlag ? 'Salvato!' : 'Salva Ora'}
              </button>

              <button
                type="button"
                onClick={exportSave}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-sky-500/20 px-2.5 py-2 text-xs font-bold text-sky-300 ring-1 ring-sky-400/35 transition hover:bg-sky-500/30"
              >
                <Download className="h-3.5 w-3.5" />
                Esporta
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  fileInputRef.current?.click();
                }}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-slate-700/80 px-2.5 py-2 text-xs font-bold text-slate-200 ring-1 ring-white/10 transition hover:bg-slate-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Importa
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            {importError && (
              <div className="rounded-lg border border-rose-400/40 bg-rose-950/70 px-3 py-1.5 text-xs text-rose-200">
                {importError}
              </div>
            )}

            {/* Double-Confirmation Reset */}
            <div className="pt-1">
              {resetStep === 0 && (
                <button
                  type="button"
                  onClick={() => setResetStep(1)}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-300 ring-1 ring-rose-400/30 transition hover:bg-rose-500/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Nuova Partita / Azzera Salvataggio
                </button>
              )}
              {resetStep === 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setResetStep(0)}
                    className="flex-1 cursor-pointer rounded-lg bg-slate-700 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetStep(2)}
                    className="flex-1 cursor-pointer rounded-lg bg-amber-600 py-2 text-xs font-bold text-white hover:bg-amber-500"
                  >
                    Sei sicuro? (1/2)
                  </button>
                </div>
              )}
              {resetStep === 2 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setResetStep(0)}
                    className="flex-1 cursor-pointer rounded-lg bg-slate-700 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={resetGame}
                    className="flex-1 cursor-pointer rounded-lg bg-rose-600 py-2 text-xs font-bold text-white hover:bg-rose-500"
                  >
                    Conferma Azzera Tutto (2/2)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Post-Ending Quick Travel between Valley & Mountain Cabin */}
          {endingCompleted && (
            <div className="rounded-xl border border-amber-400/30 bg-amber-950/30 p-3">
              <div className="mb-2 text-xs font-bold text-amber-300">
                Viaggio Rapido — Baita in Montagna
              </div>
              <button
                type="button"
                onClick={playerLocation === 'cabin' ? teleportToValley : teleportToCabin}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-400 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
              >
                <Mountain className="h-4 w-4" />
                {playerLocation === 'cabin'
                  ? 'Torna in Vallata (Segheria)'
                  : 'Sali alla Baita Panoramica'}
              </button>
            </div>
          )}

          {/* TEMPORARY DEV TEST SHORTCUT (ONLY visible when ENABLE_CREATIVE_TEST_MODE & Creative Mode active) */}
          {isCreative && (
            <div className="space-y-2 rounded-xl border border-fuchsia-400/40 bg-fuchsia-950/35 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-fuchsia-300">
                <Sparkles className="h-3.5 w-3.5" />
                [DEV] Testa Finale (Modalità Creativa)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={devForceVictoryReady}
                  className="cursor-pointer rounded-lg bg-fuchsia-500/25 px-3 py-2 text-xs font-bold text-fuchsia-100 ring-1 ring-fuchsia-400/45 transition hover:bg-fuchsia-500/35"
                >
                  Parla con Peppino (Finale)
                </button>
                <button
                  type="button"
                  onClick={teleportToCabin}
                  className="cursor-pointer rounded-lg bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
                >
                  Teletrasporta in Baita
                </button>
              </div>
            </div>
          )}
        </div>
        )}

        {/* Footer with Privacy & Return to Home button */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => setLegalModalOpen(true)}
            className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-emerald-300"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Privacy &amp; GDPR
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={returnToHome}
              className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700"
            >
              <Home className="h-3.5 w-3.5 text-emerald-400" />
              Torna alla Home
            </button>
            <button
              type="button"
              onClick={closeModal}
              className="cursor-pointer rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.98]"
            >
              Applica
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
