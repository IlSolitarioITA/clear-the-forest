import { Database, Download, Scale, ShieldCheck, Trash2, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

export function LegalModal() {
  const open = useGameStore((s) => s.legalModalOpen);
  const setOpen = useGameStore((s) => s.setLegalModalOpen);
  const exportSave = useGameStore((s) => s.exportSave);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);

  if (!open) return null;

  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-y-auto rounded-2xl border border-emerald-400/25 bg-slate-900/95 p-6 text-white shadow-2xl"
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-emerald-500/15 p-2 text-emerald-400 ring-1 ring-emerald-400/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold tracking-tight">
                Privacy, GDPR &amp; Note Legali
              </h2>
              <p className="text-xs text-slate-400">
                Clear the Forest — Informativa trasparente sul trattamento locale dei dati
              </p>
            </div>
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

        <div className="space-y-4 text-xs leading-relaxed text-slate-300 sm:text-sm">
          {/* 1. Privacy & GDPR */}
          <section className="rounded-xl border border-white/10 bg-slate-800/50 p-4">
            <div className="mb-2 flex items-center gap-2 font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h3>1. Informativa Privacy &amp; GDPR (Regolamento UE 2016/679)</h3>
            </div>
            <p>
              <strong>Clear the Forest</strong> funziona interamente in locale all&apos;interno del
              tuo browser. Il gioco <strong>non raccoglie dati personali sensibili</strong>, non
              effettua profilazione pubblicitaria, non utilizza cookie di tracciamento di terze
              parti e <strong>non invia alcuna telemetria o dato di gioco a server esterni</strong>.
            </p>
            <p className="mt-2 text-slate-400">
              Lo storage locale del dispositivo (<code className="text-emerald-300">localStorage</code>{' '}
              e copia di sicurezza su <code className="text-emerald-300">IndexedDB</code>) viene
              impiegato esclusivamente per finalità strettamente tecniche: conservare i progressi di
              gioco (soldi, potenziamenti, stato dei 10.000 alberi) e le preferenze utente (audio,
              grafica e distanza di rendering).
            </p>
          </section>

          {/* 2. Sicurezza & Salvaguardia Dati */}
          <section className="rounded-xl border border-white/10 bg-slate-800/50 p-4">
            <div className="mb-2 flex items-center gap-2 font-bold text-white">
              <Database className="h-4 w-4 text-sky-400" />
              <h3>2. Sicurezza &amp; Salvaguardia dei Salvataggi</h3>
            </div>
            <ul className="list-disc space-y-1.5 pl-4">
              <li>
                I salvataggi sono validati e sanitizzati automaticamente in ingresso (controllo
                versione schema, integrità numerica e limiti anti-corruzione).
              </li>
              <li>
                Il salvataggio automatico avviene ogni 20 secondi, a ogni potenziamento e alla
                chiusura/ricaricamento della scheda.
              </li>
              <li>
                Puoi creare in qualsiasi momento un backup locale tramite{' '}
                <strong>Esporta Salvataggio (JSON)</strong>. La pulizia dei dati del browser o della
                navigazione privata rimuove definitivamente i salvataggi locali non esportati.
              </li>
            </ul>
          </section>

          {/* 3. Note Legali & Diritti Utente */}
          <section className="rounded-xl border border-white/10 bg-slate-800/50 p-4">
            <div className="mb-2 flex items-center gap-2 font-bold text-white">
              <Scale className="h-4 w-4 text-amber-400" />
              <h3>3. Note Legali, Diritti dell&apos;Utente &amp; Crediti</h3>
            </div>
            <p>
              <strong>Clear the Forest</strong> è un videogioco / simulatore 3D indipendente fornito
              &ldquo;così com&apos;è&rdquo; (<em>as-is</em>). Non si assume alcuna responsabilità per
              eventuali perdite di salvataggi causate da bug in fase di sviluppo, pulizia cache del
              browser o corruzione di file modificati manualmente.
            </p>
            <p className="mt-2">
              In conformità al GDPR, mantieni il controllo completo e immediato sui tuoi dati locali:
              puoi <strong>accedervi ed esportarli</strong> in formato JSON leggibile oppure{' '}
              <strong>cancellarli integralmente</strong> in qualsiasi momento dalle Impostazioni.
            </p>
          </section>
        </div>

        {/* Quick Data Rights Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportSave}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-300 ring-1 ring-sky-400/35 transition hover:bg-sky-500/30"
            >
              <Download className="h-3.5 w-3.5" />
              Esporta Dati (JSON)
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
              Gestisci / Azzera in Impostazioni
            </button>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="cursor-pointer rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.98]"
          >
            Chiudi (ESC)
          </button>
        </div>
      </div>
    </div>
  );
}
