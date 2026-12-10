import { useEffect, useState } from 'react';
import { Award, MessageSquareQuote, Mountain, Sparkles, X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

type ToneChoice = 'proud' | 'tired' | 'ironic';

export function PeppinoEndingDialog() {
  const open = useGameStore((s) => s.peppinoDialogOpen);
  const setOpen = useGameStore((s) => s.setPeppinoDialogOpen);
  const teleportToCabin = useGameStore((s) => s.teleportToCabin);
  const playerName = useGameStore((s) => s.playerName);
  const gameMode = useGameStore((s) => s.gameMode);
  const felledCount = useGameStore((s) => s.felledCount);
  const totalWoodGenerated = useGameStore((s) => s.totalWoodGenerated);
  const totalWoodSold = useGameStore((s) => s.totalWoodSold);
  const sawmillStyleLevel = useGameStore((s) => s.sawmillStyleLevel);

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [tone, setTone] = useState<ToneChoice>('proud');

  useEffect(() => {
    if (open) {
      setStep(0);
      setTone('proud');
    }
  }, [open]);

  if (!open) return null;

  const woodSoldPct =
    totalWoodGenerated > 0 ? Math.min(100, (totalWoodSold / totalWoodGenerated) * 100) : 100;
  const modeText =
    gameMode === 'total'
      ? 'Disboscamento Totale (compresi tutti i ceppi!)'
      : gameMode === 'creative'
        ? 'Creativa (Test)'
        : 'Classica';

  const toneReply =
    tone === 'proud'
      ? `Ahah, si vedeva che avevi la stoffa del vero taglialegna, ${playerName}! Quando ho visto cadere le prime sequoie ho capito che non scherzavi affatto.`
      : tone === 'tired'
        ? `Ti capisco eccome, ${playerName}! Radere al suolo una vallata intera farebbe tremare le braccia a chiunque… ma guarda che spettacolo hai creato!`
        : `Ehi, qualcuno doveva pur tenere in piedi l'officina e lucidare le motoseghe mentre tu facevi il lavoro sporco! E comunque senza di me staresti ancora con l'ascietta di legno!`;

  const sawmillComment =
    sawmillStyleLevel >= 3
      ? 'Hai perfino trasformato la Segheria in un Polo Industriale VIP da copertina!'
      : sawmillStyleLevel >= 1
        ? `Hai anche dato una bella sistemata estetica alla Segheria (Lv.${sawmillStyleLevel})!`
        : 'Sei andato dritto al sodo senza perdere tempo in fronzoli estetici!';

  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-3xl border border-amber-400/35 bg-slate-900/95 text-white shadow-2xl"
      >
        {/* Peppino Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-amber-500/15 via-emerald-500/10 to-transparent px-6 py-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/20 text-amber-300 shadow-inner">
              <MessageSquareQuote className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-tight text-white">Peppino</h2>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/35">
                  Chiosco della Vallata
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Dialogo Finale • Step {step + 1} di 3
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="cursor-pointer rounded-full p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Chiudi"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Conversation Body */}
        <div className="space-y-5 p-6">
          {step === 0 && (
            <>
              <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 text-sm leading-relaxed text-slate-100">
                &ldquo;Mamma mia, <span className="font-bold text-amber-300">{playerName}</span>…
                non ci posso credere! Guarda la vallata: non è rimasto in piedi neanche un ramoscello!
                Dimmi un po&apos;, com&apos;è stata questa folle impresa?&rdquo;
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setTone('proud');
                    setStep(1);
                  }}
                  className="w-full cursor-pointer rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-left text-xs font-bold text-emerald-100 transition hover:border-emerald-400 hover:bg-emerald-500/20 sm:text-sm"
                >
                  &ldquo;È stata un&apos;impresa epica! Nessun albero poteva fermarmi.&rdquo;
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTone('tired');
                    setStep(1);
                  }}
                  className="w-full cursor-pointer rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-3 text-left text-xs font-bold text-sky-100 transition hover:border-sky-400 hover:bg-sky-500/20 sm:text-sm"
                >
                  &ldquo;Sono distrutto, non mi sento più le braccia… ma ce l&apos;ho fatta!&rdquo;
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTone('ironic');
                    setStep(1);
                  }}
                  className="w-full cursor-pointer rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-left text-xs font-bold text-amber-100 transition hover:border-amber-400 hover:bg-amber-500/20 sm:text-sm"
                >
                  &ldquo;Tutto merito mio! Tu te ne stavi comodo dietro al bancone, Peppino.&rdquo;
                </button>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-950/70 p-4 text-sm leading-relaxed text-slate-100">
                <p>&ldquo;{toneReply}&rdquo;</p>
                <p className="text-slate-300">
                  &ldquo;Diamo un&apos;occhiata al registro:{' '}
                  <span className="font-bold text-emerald-300">
                    {felledCount.toLocaleString('it-IT')} alberi abbattuti
                  </span>{' '}
                  in modalità <span className="font-bold text-amber-300">{modeText}</span>, con il{' '}
                  <span className="font-bold text-emerald-300">{woodSoldPct.toFixed(1)}%</span> di
                  legna consegnata e venduta. {sawmillComment}&rdquo;
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="w-full cursor-pointer rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 py-3 text-left text-xs font-bold text-amber-100 transition hover:border-amber-400 hover:bg-amber-500/25 sm:text-sm"
                >
                  &ldquo;E adesso? Cosa si fa dopo aver ripulito tutta la valle?&rdquo;
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="w-full cursor-pointer rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-3 text-left text-xs font-bold text-emerald-100 transition hover:border-emerald-400 hover:bg-emerald-500/25 sm:text-sm"
                >
                  &ldquo;Spero ci sia un premio all&apos;altezza, Peppino!&rdquo;
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-3 rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-950/40 via-slate-950/80 to-emerald-950/40 p-5 text-sm leading-relaxed text-slate-100">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  <Award className="h-4 w-4" />
                  Chiavi della Baita Panoramica Consegnate
                </div>
                <p>
                  &ldquo;Te la sei guadagnata, campione. Ho fatto costruire una{' '}
                  <span className="font-bold text-amber-300">baita di legno gigante</span> lassù
                  sulla vetta nord, con il camino acceso, la tua{' '}
                  <span className="font-bold text-emerald-300">Sala dei Trofei</span> con tutti gli
                  attrezzi che hai sbloccato e una terrazza affacciata sull&apos;intera vallata.
                  Sali a goderti la vista di quello che hai combinato!&rdquo;
                </p>
              </div>

              <button
                type="button"
                onClick={teleportToCabin}
                className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-400 py-3.5 text-sm font-extrabold text-slate-950 shadow-xl transition hover:brightness-105 active:scale-[0.98]"
              >
                <Mountain className="h-5 w-5" />
                <span>Sali alla Baita Panoramica in Montagna</span>
                <Sparkles className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
