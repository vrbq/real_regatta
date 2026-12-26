import React from "react";
import type { PolarData } from "../types";

interface PolarChartProps {
  polar: PolarData | null;
  onSelectVmgTwa?: (twa: number) => void;
}

export const PolarChart: React.FC<PolarChartProps> = ({ polar, onSelectVmgTwa }) => {
  if (!polar || polar.curve.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-ocean-900/60 p-4 text-center text-xs text-slate-400">
        Rejoignez la course pour afficher la polaire temps réel.
      </div>
    );
  }

  const maxSpeed = Math.max(12, Math.ceil(Math.max(...polar.curve.map((p) => p.bsp)) / 5) * 5);
  const cx = 34;
  const cy = 110;
  const R = 88;

  const toXY = (twaDeg: number, bsp: number): [number, number] => {
    const rad = (twaDeg * Math.PI) / 180;
    const r = (Math.min(bsp, maxSpeed) / maxSpeed) * R;
    // 0° = up (North/wind), 90° = right, 180° = down
    return [cx + r * Math.sin(rad), cy - r * Math.cos(rad)];
  };

  const pathD = polar.curve
    .map((pt, idx) => {
      const [x, y] = toXY(pt.twa, pt.bsp);
      return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const absTwa = Math.abs(polar.current_twa);
  const [boatX, boatY] = toXY(absTwa, polar.current_speed);
  const [upX, upY] = toXY(polar.vmg_upwind.twa, polar.vmg_upwind.bsp);
  const [dnX, dnY] = toXY(polar.vmg_downwind.twa, polar.vmg_downwind.bsp);
  const tackSign = polar.current_twa < 0 ? -1 : 1;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold uppercase tracking-wider text-slate-300">
          Polaire {polar.boat_class.toUpperCase()}
        </span>
        <span className="font-mono text-cyan-300">TWS {polar.tws.toFixed(1)} kt</span>
      </div>

      <div className="flex items-center justify-center rounded-xl border border-slate-800 bg-ocean-900/70 p-1.5">
        <svg viewBox="0 0 160 220" className="h-36 w-full max-w-[190px] md:h-48">
          {/* Concentric speed rings */}
          {[0.25, 0.5, 0.75, 1].map((frac) => (
            <g key={frac}>
              <path
                d={`M ${cx} ${cy - R * frac} A ${R * frac} ${R * frac} 0 0 1 ${cx} ${cy + R * frac}`}
                fill="none"
                stroke="#1e3a5f"
                strokeWidth="1"
              />
              <text
                x={cx + 3}
                y={cy - R * frac + 9}
                fill="#64748b"
                fontSize="8"
                fontFamily="monospace"
              >
                {(maxSpeed * frac).toFixed(0)}kt
              </text>
            </g>
          ))}

          {/* Radial angle rays */}
          {[0, 45, 90, 135, 180].map((ang) => {
            const [x, y] = toXY(ang, maxSpeed);
            const [lx, ly] = toXY(ang, maxSpeed * 1.12);
            return (
              <g key={ang}>
                <line x1={cx} y1={cy} x2={x} y2={y} stroke="#1e3a5f" strokeWidth="0.8" strokeDasharray="2 2" />
                <text
                  x={lx}
                  y={ly + 3}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="8"
                  fontFamily="monospace"
                >
                  {ang}°
                </text>
              </g>
            );
          })}

          {/* Polar curve */}
          <path d={pathD} fill="rgba(56,189,248,0.14)" stroke="#38bdf8" strokeWidth="2.2" />

          {/* Upwind VMG marker */}
          <circle cx={upX} cy={upY} r="4" fill="#34d399" />
          {/* Downwind VMG marker */}
          <circle cx={dnX} cy={dnY} r="4" fill="#fbbf24" />

          {/* Current boat vector */}
          <line x1={cx} y1={cy} x2={boatX} y2={boatY} stroke="#f43f5e" strokeWidth="2" />
          <circle cx={boatX} cy={boatY} r="4.5" fill="#f43f5e" stroke="#ffffff" strokeWidth="1.2" />
        </svg>
      </div>

      {/* VMG Quick Apply Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onSelectVmgTwa?.(tackSign * polar.vmg_upwind.twa)}
          className="min-h-[44px] rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-left transition hover:bg-emerald-500/20"
        >
          <div className="text-[10px] font-semibold uppercase text-emerald-300">VMG Près</div>
          <div className="font-mono text-xs font-bold text-white">
            {polar.vmg_upwind.twa}° • {polar.vmg_upwind.bsp} kt
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectVmgTwa?.(tackSign * polar.vmg_downwind.twa)}
          className="min-h-[44px] rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-left transition hover:bg-amber-500/20"
        >
          <div className="text-[10px] font-semibold uppercase text-amber-300">VMG Portant</div>
          <div className="font-mono text-xs font-bold text-white">
            {polar.vmg_downwind.twa}° • {polar.vmg_downwind.bsp} kt
          </div>
        </button>
      </div>
    </div>
  );
};
