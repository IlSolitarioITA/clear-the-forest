import { useRef, useState } from 'react';
import {
  Axe,
  Bot,
  Coins,
  Download,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  Trees,
  Truck,
  Upload,
} from 'lucide-react';
import { TOTAL_TREES, type GameMode } from '../config/constants';
import { getToolSpec } from '../config/upgrades';
import { useGameStore } from '../store/gameStore';

function formatDate(ts: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function HomePage() {
  const appScreen = useGameStore((s) => s.appScreen);
  const saveSlots = useGameStore((s) => s.saveSlots);
  const loadSlot = useGameStore((s) => s.loadSlot);
  const startNewGameInSlot = useGameStore((s) => s.startNewGameInSlot);
  const deleteSlot = useGameStore((s) => s.deleteSlot);
  const exportSlot = useGameStore((s) => s.exportSlot);
  const importIntoSlot = useGameStore((s) => s.importIntoSlot);
  const setLegalModalOpen = useGameStore((s) => s.setLegalModalOpen);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importTargetSlot, setImportTargetSlot] = useState<number>(0);
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<number | null>(null);
  const [newGameMode, setNewGameMode] = useState<GameMode>('classic');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (appScreen !== 'home') return null;

  const triggerImport = (slotId: number) => {
    setImportTargetSlot(slotId);
    setStatusMsg(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = importIntoSlot(importTargetSlot, text);
      if (res.ok) {
        setStatusMsg({
          type: 'ok',
          text: `Salvataggio importato nello Slot ${importTargetSlot + 1}!`,
        });
      } else {
        setStatusMsg({
          type: 'err',
          text: res.error ?? 'File di salvataggio non valido.',
        });
      }
    };
    reader.onerror = () =>
      setStatusMsg({ type: 'err', text: 'Impossibile leggere il file selezionato.' });
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-between bg-gradient-to-b from-slate-950/65 via-slate-950/35 to-slate-950/80 p-6 backdrop-blur-[2px]">
      {/* Top Hero Title */}
      <div className="mt-4 flex flex-col items-center text-center">
        <div className="mb-2.5 inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-slate-950/75 px-4 py-1 text-xs font-semibold tracking-wider text-emerald-300 uppercase shadow-lg backdrop-blur-md">
          <Trees className="h-4 w-4 text-emerald-400" />
          Simulatore PC 3D • 10.000 Alberi
        </div>
        <h1 className="text-4xl font-black tracking-tight text-white drop-shadow-2xl sm:text-6xl">
          CLEAR THE <span className="text-emerald-400">FOREST</span>
        </h1>
        <p className="mt-2 max-w-xl text-sm text-slate-200/90 drop-shadow sm:text-base">
          Abbatti 10.000 alberi tra pini, querce e sequoie giganti, potenzia motoseghe e guida
          l&apos;Harvester con la tua squadra di droni.
        </p>
      </div>

      {/* Center 3-Slot Save Manager */}
      <div className="w-full max-w-4xl">
        {statusMsg && (
          <div
            className={`mb-3 rounded-xl border px-4 py-2 text-center text-xs font-semibold shadow-lg backdrop-blur-md ${
              statusMsg.type === 'ok'
                ? 'border-emerald-400/50 bg-emerald-950/85 text-emerald-200'
                : 'border-rose-400/50 bg-rose-950/85 text-rose-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs font-semibold text-slate-300">Modalità Nuova Partita:</span>
          <div className="inline-flex rounded-xl border border-white/15 bg-slate-950/80 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setNewGameMode('classic')}
              className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition ${
                newGameMode === 'classic'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Classica (10.000 alberi)
            </button>
            <button
              type="button"
              onClick={() => setNewGameMode('total')}
              className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition ${
                newGameMode === 'total'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Disboscamento Totale (10k Alberi + 10k Ceppi)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {saveSlots.map((slot) => {
            const isTotal = slot.gameMode === 'total';
            const totalUnits = isTotal ? TOTAL_TREES * 2 : TOTAL_TREES;
            const doneUnits = isTotal ? slot.felledCount + slot.stumpsClearedCount : slot.felledCount;
            const pct = ((doneUnits / totalUnits) * 100).toFixed(2);
            const toolName = getToolSpec(slot.unlockedToolTier).name;
            const confirming = confirmDeleteSlot === slot.slotId;

            return (
              <div
                key={slot.slotId}
                className="flex flex-col justify-between rounded-2xl border border-white/15 bg-slate-950/80 p-5 text-white shadow-2xl backdrop-blur-md transition hover:border-emerald-400/45"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-bold tracking-wider text-emerald-400 uppercase">
                      Slot {slot.slotId + 1}
                    </span>
                    {!slot.empty && (
                      <span className="font-mono text-[11px] text-slate-400">
                        {formatDate(slot.savedAt)}
                      </span>
                    )}
                  </div>

                  {slot.empty ? (
                    <div className="my-6 flex flex-col items-center justify-center text-center">
                      <div className="mb-2 rounded-full bg-slate-800/80 p-3 text-slate-400">
                        <Trees className="h-6 w-6" />
                      </div>
                      <div className="text-sm font-bold text-slate-200">Slot Vuoto</div>
                      <div className="mt-1 text-xs text-slate-400">
                        Inizia una nuova foresta da 10.000 alberi o importa un JSON
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            isTotal
                              ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35'
                              : 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30'
                          }`}
                        >
                          {isTotal ? 'Disboscamento Totale' : 'Modalità Classica'}
                        </span>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-300">
                            {isTotal ? 'Progresso Totale' : 'Foresta Disboscata'}
                          </span>
                          <span className="font-mono font-bold text-emerald-400">{pct}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400"
                            style={{ width: `${Math.min(100, Number(pct))}%` }}
                          />
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-slate-400">
                          {isTotal
                            ? `${doneUnits.toLocaleString('it-IT')} / 20.000 (Alberi: ${slot.felledCount.toLocaleString('it-IT')} • Ceppi: ${slot.stumpsClearedCount.toLocaleString('it-IT')})`
                            : `${slot.felledCount.toLocaleString('it-IT')} / 10.000 alberi`}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/90 px-2.5 py-1.5">
                          <Coins className="h-3.5 w-3.5 text-amber-400" />
                          <span className="font-mono font-bold text-amber-300">
                            ${slot.money.toLocaleString('it-IT')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/90 px-2.5 py-1.5">
                          <Bot className="h-3.5 w-3.5 text-sky-400" />
                          <span className="font-mono text-slate-200">{slot.droneCount} Droni</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-lg bg-slate-900/70 px-2.5 py-1.5 text-[11px] text-slate-300">
                        <span className="flex items-center gap-1.5 truncate">
                          <Axe className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                          <span className="truncate">{toolName}</span>
                        </span>
                        {slot.harvesterLevel > 0 && (
                          <span className="ml-1 flex shrink-0 items-center gap-1 font-bold text-amber-300">
                            <Truck className="h-3 w-3" />
                            Lv.{slot.harvesterLevel}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Slot Actions */}
                <div className="mt-4 space-y-2 border-t border-white/10 pt-3.5">
                  {slot.empty ? (
                    <button
                      type="button"
                      onClick={() => startNewGameInSlot(slot.slotId, newGameMode)}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-emerald-400 active:scale-[0.98]"
                    >
                      <Plus className="h-4 w-4" />
                      Nuova Partita ({newGameMode === 'total' ? 'Totale' : 'Classica'})
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => loadSlot(slot.slotId)}
                      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-emerald-400 active:scale-[0.98]"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Continua Partita
                    </button>
                  )}

                  <div className="flex items-center gap-1.5">
                    {!slot.empty && (
                      <button
                        type="button"
                        onClick={() => exportSlot(slot.slotId)}
                        className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-slate-800/90 py-1.5 text-[11px] font-semibold text-sky-300 transition hover:bg-slate-700"
                        title="Esporta JSON"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Esporta
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => triggerImport(slot.slotId)}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-slate-800/90 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700"
                      title="Importa JSON"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Importa
                    </button>

                    {!slot.empty && !confirming && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlot(slot.slotId)}
                        className="cursor-pointer rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-rose-300 transition hover:bg-rose-500/30"
                        title="Elimina Slot"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    {confirming && (
                      <button
                        type="button"
                        onClick={() => {
                          deleteSlot(slot.slotId);
                          setConfirmDeleteSlot(null);
                        }}
                        className="cursor-pointer rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500"
                      >
                        Conferma
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {/* Bottom Footer */}
      <div className="flex items-center gap-4 text-xs text-slate-300">
        <span>Salvataggi 100% locali nel browser (localStorage + IndexedDB)</span>
        <span className="text-slate-600">•</span>
        <button
          type="button"
          onClick={() => setLegalModalOpen(true)}
          className="flex cursor-pointer items-center gap-1.5 font-semibold text-emerald-300 transition hover:text-emerald-200"
        >
          <ShieldCheck className="h-4 w-4" />
          Privacy, GDPR &amp; Note Legali
        </button>
      </div>
    </div>
  );
}
