import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FastForward,
  Flag,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { TUTORIAL_STEPS, type TutorialScoreEntry } from "../engine/tutorialMission";

interface TutorialHudBannerProps {
  stepIndex: number;
  completed: boolean;
  windZone: string;
  simTimeMs: number;
  elapsedMinutes: number;
  scoreboard: TutorialScoreEntry[];
  paused: boolean;
  awaitingAction: boolean;
  resumeToast: string | null;
  speedMultiplier: number;
  isAdminCheat?: boolean;
  onTogglePause: () => void;
  onConfirmResume: () => void;
  onChangeSpeed: (mult: number) => void;
  onFastForward30m: () => void;
  onSkipStep: () => void;
  onRestart: () => void;
  onExit: () => void;
}

function formatDuration(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}h${String(m).padStart(2, "0")}`;
}

function formatSimClock(simTimeMs: number, elapsedMinutes: number): { clock: string; elapsed: string } {
  const d = new Date(simTimeMs);
  // Start is Day 1 at 08:00 (480 min into day 1)
  const day = Math.floor((8 * 60 + elapsedMinutes) / 1440) + 1;
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return {
    clock: `Jour ${day} • ${hh}h${mm}`,
    elapsed: formatDuration(elapsedMinutes),
  };
}

export const TutorialHudBanner: React.FC<TutorialHudBannerProps> = ({
  stepIndex,
  completed,
  windZone,
  simTimeMs,
  elapsedMinutes,
  scoreboard,
  paused,
  awaitingAction,
  resumeToast,
  speedMultiplier,
  isAdminCheat = false,
  onTogglePause,
  onConfirmResume,
  onChangeSpeed,
  onFastForward30m,
  onSkipStep,
  onRestart,
  onExit,
}) => {
  // Expand automatically when waiting for a guided action; collapse on mobile when sailing
  const [minimized, setMinimized] = useState(false);
  const [showScores, setShowScores] = useState(false);
  const current = TUTORIAL_STEPS[Math.min(stepIndex, TUTORIAL_STEPS.length - 1)];
  const { clock, elapsed } = formatSimClock(simTimeMs, elapsedMinutes);

  useEffect(() => {
    if (awaitingAction || completed) {
      setMinimized(false);
    } else if (typeof window !== "undefined" && window.innerWidth < 768) {
      setMinimized(true);
    }
  }, [awaitingAction, stepIndex, completed]);

  const verdict =
    elapsedMinutes <= 13 * 60 + 30
      ? "Exceptionnel ! Vous avez parfaitement exploité le Mistral."
      : elapsedMinutes <= 15 * 60 + 30
        ? "Très belle traversée, proche d'une navigation de skipper confirmé (~15h00)."
        : "Bravo pour cette première traversée ! En montant bien chercher le Mistral à la Porte 4, on descend autour de 13h–15h.";

  return (
    <>
      {resumeToast && (
        <div className="pointer-events-none fixed left-1/2 top-[58px] z-40 -translate-x-1/2 rounded-full border border-emerald-400/70 bg-emerald-950/95 px-3.5 py-1.5 text-xs font-bold text-emerald-200 shadow-2xl backdrop-blur-md">
          ✓ {resumeToast}
        </div>
      )}
      <div
        className={`pointer-events-auto absolute left-2.5 right-2.5 top-[58px] z-30 rounded-2xl border bg-ocean-950/94 shadow-2xl backdrop-blur-md md:left-auto md:right-14 md:top-20 md:w-full md:max-w-md ${
          awaitingAction && !completed
            ? "border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.28)]"
            : "border-amber-400/45"
        }`}
      >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-3 py-2">
        <button
          type="button"
          onClick={() => setMinimized((m) => !m)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
            {completed ? <Flag className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 truncate text-xs font-bold text-amber-300">
              <span className="truncate">
                {completed
                  ? `Arrivée Ajaccio (${elapsed}) !`
                  : `Étape ${stepIndex + 1}/${TUTORIAL_STEPS.length} • ${current.title.replace(/^\d+\.\s*/, "")}`}
              </span>
              {awaitingAction && !completed && (
                <span className="shrink-0 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold text-ocean-950">
                  PAUSE
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 truncate text-[10px] text-cyan-300">
              <span className="flex items-center gap-1 font-mono font-bold text-white">
                <Clock className="h-3 w-3 text-cyan-400" /> {clock}
              </span>
              <span className="text-slate-400">(+{elapsed})</span>
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {isAdminCheat && minimized && !completed && (
            <button
              type="button"
              onClick={onFastForward30m}
              className="flex h-8 items-center gap-0.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 font-mono text-[10px] font-bold text-amber-200"
              title="Admin : Avancer de 30 minutes simulées"
            >
              <FastForward className="h-3 w-3" /> +30m
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMinimized(false);
              setShowScores((s) => !s);
            }}
            title="Tableau des scores du tuto"
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
              showScores ? "bg-amber-400/25 text-amber-300" : "text-slate-400 hover:bg-ocean-800 hover:text-white"
            }`}
          >
            <Trophy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            title={minimized ? "Agrandir le guide" : "Réduire le guide"}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-ocean-800 hover:text-white"
          >
            {minimized ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onExit}
            title="Quitter le tutoriel"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="max-h-[42dvh] space-y-2 overflow-y-auto p-3 text-xs md:max-h-[65dvh]">
          {/* Wind zone badge + Progress dots */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-medium text-sky-300">{windZone}</span>
            <span className="shrink-0 font-mono text-[10px] text-slate-400">
              {paused ? "PAUSE" : `×${speedMultiplier}`}
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {TUTORIAL_STEPS.map((s, idx) => (
              <div
                key={s.id}
                className={`h-1.5 rounded-full transition ${
                  completed || idx < stepIndex
                    ? "bg-emerald-400"
                    : idx === stepIndex
                      ? "bg-amber-400"
                      : "bg-slate-800"
                }`}
              />
            ))}
          </div>

          {showScores && !completed ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-300">Tableau des scores (Marseille → Ajaccio)</span>
                <button
                  type="button"
                  onClick={() => setShowScores(false)}
                  className="text-[11px] text-cyan-300 hover:underline"
                >
                  Retour mission
                </button>
              </div>
              <div className="space-y-1">
                {scoreboard.map((row, idx) => (
                  <div
                    key={row.id}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] ${
                      row.isPlayer
                        ? "border border-cyan-400/40 bg-cyan-500/15 font-bold text-white"
                        : "bg-ocean-900/70 text-slate-300"
                    }`}
                  >
                    <span className="truncate">
                      #{idx + 1} {row.label} {row.date ? `(${row.date})` : ""}
                    </span>
                    <span className="ml-2 shrink-0 font-mono text-cyan-300">
                      {formatDuration(row.minutes)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : completed ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-emerald-100">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div className="space-y-1">
                  <div>
                    Temps final : <strong className="font-mono text-white">{elapsed}</strong>{" "}
                    <span className="text-emerald-300">(Bonne traversée moyenne : ~15h00 • Optimal : 12h45)</span>
                  </div>
                  <p className="text-[11px] text-slate-200">{verdict}</p>
                </div>
              </div>

              {/* Tutorial Scoreboard */}
              <div className="space-y-1 rounded-xl border border-slate-800 bg-ocean-900/60 p-2.5">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                  <Trophy className="h-3.5 w-3.5" /> Tableau des scores — Marseille → Ajaccio
                </div>
                {scoreboard.slice(0, 6).map((row, idx) => (
                  <div
                    key={row.id}
                    className={`flex items-center justify-between rounded-lg px-2 py-1 text-[11px] ${
                      row.isPlayer
                        ? "bg-cyan-500/20 font-bold text-white"
                        : "text-slate-300"
                    }`}
                  >
                    <span className="truncate">
                      #{idx + 1} {row.label} {row.date ? `(${row.date})` : ""}
                    </span>
                    <span className="ml-2 shrink-0 font-mono text-cyan-300">
                      {formatDuration(row.minutes)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onExit}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 font-bold text-ocean-950 hover:bg-emerald-400"
                >
                  <Flag className="h-4 w-4" /> Passer aux vraies courses !
                </button>
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-slate-700 px-3 text-slate-300 hover:bg-ocean-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Rejouer
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="font-bold text-white">{current.title}</div>
                <p className="mt-1 leading-relaxed text-slate-300">{current.explanation}</p>
              </div>

              {awaitingAction ? (
                <div className="rounded-xl border border-amber-400/70 bg-amber-500/15 p-2.5 text-amber-100">
                  <div className="text-[11px] font-extrabold text-amber-300">
                    ⏸ Jeu en pause — À vous de jouer :
                  </div>
                  <div className="mt-0.5 font-medium">{current.actionPrompt}</div>
                  {current.highlightTarget === "resume" && (
                    <button
                      type="button"
                      onClick={onConfirmResume}
                      className="mt-2 flex min-h-[38px] w-full animate-pulse items-center justify-center gap-1.5 rounded-xl bg-emerald-400 text-xs font-extrabold text-ocean-950 shadow-lg"
                    >
                      <Play className="h-3.5 w-3.5" /> C&apos;est parti vers l&apos;arrivée !
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-2.5 text-cyan-100">
                  <span className="font-bold text-cyan-300">Objectif : </span>
                  {current.objective}
                </div>
              )}

              <p className="text-[11px] italic text-slate-400">💡 {current.hint}</p>

              {/* Time & Step Controls (normal mode: Pause/Play only; speed & skip reserved for Admin mode) */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-ocean-900 px-2.5 text-[11px] font-semibold text-slate-200 hover:border-cyan-400"
                    title={paused ? "Reprendre" : "Pause"}
                  >
                    {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span>{paused ? "Reprendre" : "Pause"}</span>
                  </button>
                  {isAdminCheat && (
                    <>
                      {[60, 180].map((mult) => (
                        <button
                          key={mult}
                          type="button"
                          onClick={() => onChangeSpeed(mult)}
                          className={`min-h-[36px] rounded-lg px-2 font-mono text-[11px] font-bold ${
                            speedMultiplier === mult
                              ? "bg-amber-400 text-ocean-950"
                              : "border border-amber-500/40 bg-ocean-900 text-amber-200"
                          }`}
                        >
                          ×{mult}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={onFastForward30m}
                        className="flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 font-mono text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                        title="Admin : Avancer de 30 minutes simulées"
                      >
                        <FastForward className="h-3.5 w-3.5" /> +30m
                      </button>
                    </>
                  )}
                </div>

                {isAdminCheat && (
                  <button
                    type="button"
                    onClick={onSkipStep}
                    className="flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/20"
                  >
                    Passer <SkipForward className="h-3 w-3" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      </div>
    </>
  );
};
