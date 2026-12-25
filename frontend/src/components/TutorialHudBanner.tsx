import React, { useState } from "react";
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
  X,
} from "lucide-react";
import { TUTORIAL_STEPS } from "../engine/tutorialMission";

interface TutorialHudBannerProps {
  stepIndex: number;
  completed: boolean;
  windZone: string;
  simTimeMs: number;
  elapsedMinutes: number;
  paused: boolean;
  speedMultiplier: number;
  onTogglePause: () => void;
  onChangeSpeed: (mult: number) => void;
  onFastForward30m: () => void;
  onSkipStep: () => void;
  onRestart: () => void;
  onExit: () => void;
}

function formatSimClock(simTimeMs: number, elapsedMinutes: number): { clock: string; elapsed: string } {
  const d = new Date(simTimeMs);
  const day = Math.floor(elapsedMinutes / 1440) + 1;
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const eH = Math.floor(elapsedMinutes / 60);
  const eM = elapsedMinutes % 60;
  return {
    clock: `Jour ${day} • ${hh}h${mm}`,
    elapsed: `${String(eH).padStart(2, "0")}h${String(eM).padStart(2, "0")}`,
  };
}

export const TutorialHudBanner: React.FC<TutorialHudBannerProps> = ({
  stepIndex,
  completed,
  windZone,
  simTimeMs,
  elapsedMinutes,
  paused,
  speedMultiplier,
  onTogglePause,
  onChangeSpeed,
  onFastForward30m,
  onSkipStep,
  onRestart,
  onExit,
}) => {
  const [minimized, setMinimized] = useState(false);
  const current = TUTORIAL_STEPS[Math.min(stepIndex, TUTORIAL_STEPS.length - 1)];
  const { clock, elapsed } = formatSimClock(simTimeMs, elapsedMinutes);

  return (
    <div className="pointer-events-auto absolute right-2.5 top-[68px] z-30 w-[calc(100vw-20px)] max-w-md rounded-2xl border border-amber-400/45 bg-ocean-950/94 shadow-2xl backdrop-blur-md md:right-14 md:top-20">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
            {completed ? <Flag className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-amber-300">
              {completed
                ? "Bravo ! Arrivée à Ajaccio !"
                : `Étape ${stepIndex + 1}/${TUTORIAL_STEPS.length} • Porte ${stepIndex + 1}`}
            </div>
            <div className="flex items-center gap-2 truncate text-[10px] text-cyan-300">
              <span className="flex items-center gap-1 font-mono font-bold text-white">
                <Clock className="h-3 w-3 text-cyan-400" /> {clock}
              </span>
              <span className="text-slate-400">(+{elapsed})</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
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
        <div className="space-y-2.5 p-3.5 text-xs">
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

          {completed ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  Traversée Marseille → Ajaccio terminée en <strong>{elapsed}</strong> ! Vous
                  maîtrisez maintenant la <strong>zone morte</strong>, le{" "}
                  <strong>changement de voiles</strong>, le mode <strong>Vent fixe (TWA)</strong> et
                  le <strong>vent fort vs faible</strong>.
                </div>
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

              <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-2.5 text-cyan-100">
                <span className="font-bold text-cyan-300">Objectif : </span>
                {current.objective}
              </div>

              <p className="text-[11px] italic text-slate-400">💡 {current.hint}</p>

              {/* Time & Step Controls */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onTogglePause}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-700 bg-ocean-900 text-slate-200 hover:border-cyan-400"
                    title={paused ? "Reprendre" : "Pause"}
                  >
                    {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  </button>
                  {[180, 360].map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      onClick={() => onChangeSpeed(mult)}
                      className={`min-h-[36px] rounded-lg px-2 font-mono text-[11px] font-bold ${
                        speedMultiplier === mult
                          ? "bg-cyan-500 text-ocean-950"
                          : "border border-slate-700 bg-ocean-900 text-slate-300"
                      }`}
                    >
                      ×{mult}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={onFastForward30m}
                    className="flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 font-mono text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
                    title="Avancer de 30 minutes simulées"
                  >
                    <FastForward className="h-3.5 w-3.5" /> +30m
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onSkipStep}
                  className="flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-700 px-2.5 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white"
                >
                  Passer <SkipForward className="h-3 w-3" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
