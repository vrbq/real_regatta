import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Compass, Sailboat } from "lucide-react";
import type { Boat } from "../types";

interface CompassControlProps {
  boat: Boat;
  onUpdateControl: (payload: {
    mode?: "HDG" | "TWA";
    target_value?: number;
    sail_mode?: "AUTO" | "MANUAL";
    current_sail?: Boat["current_sail"];
  }) => Promise<void>;
}

const SAILS: { id: Boat["current_sail"]; label: string }[] = [
  { id: "JIB", label: "Jib" },
  { id: "LIGHT_JIB", label: "L.Jib" },
  { id: "CODE_0", label: "Code 0" },
  { id: "GENNAKER", label: "Genn." },
  { id: "SPI", label: "Spi" },
];

function wrap360(v: number): number {
  return ((v % 360) + 360) % 360;
}

function clampTwa(v: number): number {
  return Math.max(-180, Math.min(180, v));
}

export const CompassControl: React.FC<CompassControlProps> = ({ boat, onUpdateControl }) => {
  const [localVal, setLocalVal] = useState<number>(boat.target_value);
  const [busy, setBusy] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!draggingRef.current) {
      setLocalVal(boat.target_value);
    }
  }, [boat.target_value, boat.mode]);

  const commitValue = async (mode: "HDG" | "TWA", val: number) => {
    const clean = mode === "HDG" ? Math.round(wrap360(val)) : Math.round(clampTwa(val));
    setLocalVal(clean);
    setBusy(true);
    try {
      await onUpdateControl({ mode, target_value: clean });
    } finally {
      setBusy(false);
    }
  };

  const nudge = (delta: number) => {
    const next = boat.mode === "HDG" ? wrap360(localVal + delta) : clampTwa(localVal + delta);
    void commitValue(boat.mode, next);
  };

  // Desktop keyboard shortcuts: ArrowLeft / ArrowRight (±1° or Shift ±5°)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        nudge(e.shiftKey ? -5 : -1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        nudge(e.shiftKey ? 5 : 1);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boat.mode, localVal]);

  const computeAngleFromPointer = (clientX: number, clientY: number): number | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const deg = wrap360((Math.atan2(dx, -dy) * 180) / Math.PI);
    return Math.round(deg);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ang = computeAngleFromPointer(e.clientX, e.clientY);
    if (ang !== null) {
      if (boat.mode === "HDG") {
        setLocalVal(ang);
      } else {
        const signed = ((boat.twd - ang + 540) % 360) - 180;
        setLocalVal(Math.round(signed));
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    const ang = computeAngleFromPointer(e.clientX, e.clientY);
    if (ang !== null) {
      if (boat.mode === "HDG") {
        setLocalVal(ang);
      } else {
        const signed = ((boat.twd - ang + 540) % 360) - 180;
        setLocalVal(Math.round(signed));
      }
    }
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    void commitValue(boat.mode, localVal);
  };

  const displayHeading =
    boat.mode === "HDG" ? wrap360(localVal) : wrap360(boat.twd - localVal);

  const penaltyActive =
    boat.sail_penalty_until && new Date(boat.sail_penalty_until).getTime() > Date.now();

  return (
    <div className="space-y-3">
      {boat.is_grounded && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs font-medium text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          Échoué ! Virez vers le large pour vous dégager (vitesse 10 %).
        </div>
      )}

      {/* HDG vs TWA Mode Toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-ocean-900/90 p-1">
        <button
          type="button"
          onClick={() => void commitValue("HDG", boat.heading)}
          className={`min-h-[44px] rounded-lg text-xs font-bold transition ${
            boat.mode === "HDG"
              ? "bg-cyan-500 text-ocean-950 shadow"
              : "text-slate-300 hover:text-white"
          }`}
        >
          CAP FIXE (HDG)
        </button>
        <button
          type="button"
          onClick={() => void commitValue("TWA", boat.twa)}
          className={`min-h-[44px] rounded-lg text-xs font-bold transition ${
            boat.mode === "TWA"
              ? "bg-amber-400 text-ocean-950 shadow"
              : "text-slate-300 hover:text-white"
          }`}
        >
          VENT FIXE (TWA)
        </button>
      </div>

      {/* Interactive Touch/Drag Compass Rose */}
      <div className="flex items-center justify-center">
        <svg
          ref={svgRef}
          viewBox="0 0 180 180"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="h-40 w-40 touch-none select-none cursor-grab active:cursor-grabbing"
        >
          <circle cx="90" cy="90" r="78" fill="#07162a" stroke="#1e3a5f" strokeWidth="2.5" />
          <circle cx="90" cy="90" r="56" fill="none" stroke="#122b49" strokeWidth="1" strokeDasharray="3 3" />

          {/* Cardinal labels */}
          <text x="90" y="24" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="bold">N</text>
          <text x="158" y="94" textAnchor="middle" fill="#94a3b8" fontSize="10">E</text>
          <text x="90" y="164" textAnchor="middle" fill="#94a3b8" fontSize="10">S</text>
          <text x="22" y="94" textAnchor="middle" fill="#94a3b8" fontSize="10">O</text>

          {/* Wind direction indicator (TWD = where wind comes FROM) */}
          <g transform={`rotate(${boat.twd} 90 90)`}>
            <line x1="90" y1="16" x2="90" y2="40" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
            <polygon points="90,46 85,36 95,36" fill="#38bdf8" />
          </g>

          {/* Boat heading needle */}
          <g transform={`rotate(${displayHeading} 90 90)`}>
            <line x1="90" y1="90" x2="90" y2="24" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
            <polygon points="90,18 84,31 96,31" fill="#f59e0b" />
          </g>

          <circle cx="90" cy="90" r="24" fill="#050d1a" stroke="#1e3a5f" strokeWidth="1.5" />
          <text x="90" y="88" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="bold" fontFamily="monospace">
            {boat.mode === "HDG" ? `${Math.round(wrap360(localVal))}°` : `${localVal > 0 ? "+" : ""}${Math.round(localVal)}°`}
          </text>
          <text x="90" y="102" textAnchor="middle" fill="#64748b" fontSize="8" fontWeight="bold">
            {boat.mode}
          </text>
        </svg>
      </div>

      {/* Thumb-friendly +/- steering buttons (>= 44px) */}
      <div className="grid grid-cols-4 gap-1.5">
        {[-10, -1, 1, 10].map((d) => (
          <button
            key={d}
            type="button"
            disabled={busy}
            onClick={() => nudge(d)}
            className="min-h-[44px] rounded-xl border border-slate-700 bg-ocean-900 font-mono text-sm font-bold text-slate-100 transition hover:border-cyan-400 hover:bg-ocean-800 active:scale-95 disabled:opacity-50"
          >
            {d > 0 ? `+${d}°` : `${d}°`}
          </button>
        ))}
      </div>

      {/* Sail Selection (AUTO / MANUAL) */}
      <div className="space-y-2 rounded-xl border border-slate-800 bg-ocean-900/60 p-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Sailboat className="h-4 w-4 text-cyan-400" />
            Voile : <span className="text-cyan-300">{boat.current_sail}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              void onUpdateControl({ sail_mode: boat.sail_mode === "AUTO" ? "MANUAL" : "AUTO" })
            }
            className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold transition ${
              boat.sail_mode === "AUTO"
                ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
            }`}
          >
            {boat.sail_mode === "AUTO" ? "AUTO" : "MANUEL"}
          </button>
        </div>

        {penaltyActive && (
          <div className="text-[11px] text-amber-300">
            Changement de voile en cours (-30 % vitesse)…
          </div>
        )}

        <div className="grid grid-cols-5 gap-1">
          {SAILS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() =>
                void onUpdateControl({ sail_mode: "MANUAL", current_sail: s.id })
              }
              className={`min-h-[40px] rounded-lg text-[10px] font-bold transition ${
                boat.current_sail === s.id
                  ? "bg-cyan-500 text-ocean-950"
                  : "bg-ocean-950/80 text-slate-300 hover:bg-ocean-800"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <p className="hidden text-center text-[10px] text-slate-500 md:block">
        <Compass className="mr-1 inline h-3 w-3" />
        Raccourcis clavier : ← / → (±1°), Shift + ← / → (±5°)
      </p>
    </div>
  );
};
