import React from "react";

interface VrWindForecastStripProps {
  offsetHours: number;
  windVisible: boolean;
  onChangeOffset: (hours: number) => void;
  onToggleWind: () => void;
}

const FORECAST_STEPS = [
  { label: "Direct", hours: 0 },
  { label: "+3h", hours: 3 },
  { label: "+6h", hours: 6 },
  { label: "+12h", hours: 12 },
  { label: "+24h", hours: 24 },
  { label: "+48h", hours: 48 },
  { label: "+72h", hours: 72 },
];

export const VrWindForecastStrip: React.FC<VrWindForecastStripProps> = ({
  offsetHours,
  windVisible,
  onChangeOffset,
  onToggleWind,
}) => {
  return (
    <div
      aria-label="Prévisions du vent"
      className="pointer-events-auto flex flex-col overflow-hidden rounded-xl border border-slate-600/60 bg-ocean-950/88 shadow-2xl backdrop-blur-md"
    >
      <button
        type="button"
        onClick={onToggleWind}
        className={`min-h-[30px] w-[46px] border-b border-slate-700/80 text-[10px] font-bold transition ${
          !windVisible
            ? "bg-slate-700 text-white"
            : "text-slate-400 hover:bg-ocean-900 hover:text-white"
        }`}
      >
        Masq.
      </button>

      {FORECAST_STEPS.map((step) => {
        const active = windVisible && offsetHours === step.hours;
        return (
          <button
            key={step.hours}
            type="button"
            onClick={() => {
              if (!windVisible) onToggleWind();
              onChangeOffset(step.hours);
            }}
            className={`min-h-[30px] w-[46px] border-b border-slate-800/70 font-mono text-[10px] font-bold transition last:border-b-0 ${
              active
                ? "bg-sky-500 text-ocean-950 shadow-inner"
                : "text-slate-200 hover:bg-ocean-900"
            }`}
          >
            {step.label}
          </button>
        );
      })}
    </div>
  );
};
