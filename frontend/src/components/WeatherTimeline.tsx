import React, { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Wind } from "lucide-react";

interface WeatherTimelineProps {
  offsetHours: number;
  onChange: (hours: number) => void;
  windVisible: boolean;
  onToggleWind: () => void;
}

export const WeatherTimeline: React.FC<WeatherTimelineProps> = ({
  offsetHours,
  onChange,
  windVisible,
  onToggleWind,
}) => {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      onChange(offsetHours >= 120 ? 0 : offsetHours + 3);
    }, 900);
    return () => window.clearInterval(id);
  }, [playing, offsetHours, onChange]);

  return (
    <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-cyan-500/25 bg-ocean-950/88 px-3 py-2 shadow-xl backdrop-blur-md">
      <button
        type="button"
        onClick={onToggleWind}
        title={windVisible ? "Masquer les particules de vent" : "Afficher les particules de vent"}
        className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border transition ${
          windVisible
            ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-300"
            : "border-slate-700 bg-ocean-900/70 text-slate-400"
        }`}
      >
        <Wind className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={() => setPlaying((p) => !p)}
        title={playing ? "Pause météo" : "Animer prévision météo"}
        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-700 bg-ocean-900/80 text-slate-200 transition hover:border-cyan-400/50"
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </button>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between text-[11px] font-medium">
          <span className="text-slate-400">Météo GFS</span>
          <span className="font-mono font-bold text-cyan-300">
            {offsetHours === 0 ? "LIVE (T+0h)" : `T+${offsetHours}h`}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={120}
          step={3}
          value={offsetHours}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label="Prévision météo en heures"
          className="mt-1 h-2 w-full cursor-pointer accent-cyan-400"
        />
      </div>

      {offsetHours > 0 && (
        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            onChange(0);
          }}
          title="Revenir au direct (T+0h)"
          className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-700 bg-ocean-900/80 text-slate-300 hover:border-cyan-400/50"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      )}
    </div>
  );
};
