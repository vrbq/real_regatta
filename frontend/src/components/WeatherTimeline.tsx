import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Wind } from "lucide-react";

interface WeatherTimelineProps {
  offsetHours: number;
  onChange: (hours: number) => void;
  windVisible: boolean;
  onToggleWind: () => void;
  compact?: boolean;
}

function formatForecastLabel(offsetHours: number): string {
  if (offsetHours <= 0) return "DIRECT (+0h)";
  const target = new Date(Date.now() + offsetHours * 3600_000);
  const days = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
  const day = days[target.getDay()];
  const hh = String(target.getHours()).padStart(2, "0");
  return `+${offsetHours}h (${day} ${hh}h)`;
}

export const WeatherTimeline: React.FC<WeatherTimelineProps> = ({
  offsetHours,
  onChange,
  windVisible,
  onToggleWind,
  compact = false,
}) => {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      onChange(offsetHours >= 120 ? 0 : Math.min(120, offsetHours + 3));
    }, 850);
    return () => window.clearInterval(id);
  }, [playing, offsetHours, onChange]);

  const step = (delta: number) => {
    setPlaying(false);
    onChange(Math.max(0, Math.min(120, offsetHours + delta)));
  };

  return (
    <div
      className={`pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-cyan-500/35 bg-ocean-950/92 shadow-xl backdrop-blur-md ${
        compact ? "px-2 py-1" : "px-3 py-1.5"
      }`}
    >
      <button
        type="button"
        onClick={onToggleWind}
        title={windVisible ? "Masquer les particules de vent" : "Afficher les particules de vent"}
        aria-label="Afficher ou masquer le vent"
        className={`flex shrink-0 items-center justify-center rounded-xl border transition active:scale-95 ${
          compact ? "h-7 w-7" : "h-8 w-8"
        } ${
          windVisible
            ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-300"
            : "border-slate-700 bg-ocean-900/70 text-slate-400"
        }`}
      >
        <Wind className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={() => setPlaying((p) => !p)}
        title={playing ? "Pause prévision vent" : "Animer la prévision vent"}
        aria-label={playing ? "Pause prévision vent" : "Animer la prévision vent"}
        className={`flex shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-ocean-900/80 text-slate-200 transition hover:border-cyan-400/50 active:scale-95 ${
          compact ? "h-7 w-7" : "h-8 w-8"
        }`}
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      </button>

      <button
        type="button"
        onClick={() => step(-3)}
        disabled={offsetHours <= 0}
        aria-label="Reculer prévision de 3 heures"
        className="flex h-7 w-6 shrink-0 items-center justify-center rounded-lg bg-ocean-900/80 text-slate-300 hover:text-white disabled:opacity-35"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-1 text-[10px] leading-none">
          <span className="truncate font-semibold text-slate-400">
            {compact ? "Vent" : "Prévision vent"}
          </span>
          <span className="shrink-0 font-mono font-extrabold text-cyan-300">
            {formatForecastLabel(offsetHours)}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={120}
          step={1}
          value={offsetHours}
          onChange={(e) => {
            setPlaying(false);
            onChange(Number(e.target.value));
          }}
          aria-label="Barre d'heure de prévision des vents"
          className="mt-1 h-2 w-full cursor-pointer accent-cyan-400"
        />
      </div>

      <button
        type="button"
        onClick={() => step(3)}
        disabled={offsetHours >= 120}
        aria-label="Avancer prévision de 3 heures"
        className="flex h-7 w-6 shrink-0 items-center justify-center rounded-lg bg-ocean-900/80 text-slate-300 hover:text-white disabled:opacity-35"
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>

      {offsetHours > 0 && (
        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            onChange(0);
          }}
          title="Revenir au direct (+0h)"
          aria-label="Revenir au direct"
          className={`flex shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 active:scale-95 ${
            compact ? "h-7 w-7" : "h-8 w-8"
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};
