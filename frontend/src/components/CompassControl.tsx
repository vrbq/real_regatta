import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Compass, FlipHorizontal2, Sailboat, Target, X } from "lucide-react";
import { bestSailFor, computePolarData, computeSignedTwa, polarSpeed, SAIL_INFO, sailEfficiency } from "../engine/sailing";
import type { TutorialHighlightTarget } from "../engine/tutorialMission";
import type { Boat } from "../types";

interface CompassControlProps {
  boat: Boat;
  boatClass?: string;
  highlightTarget?: TutorialHighlightTarget;
  recommendedSail?: Boat["current_sail"];
  nextCheckpointName?: string;
  onAimNextCheckpoint?: () => void;
  onPreviewHeading?: (hdg: number | null) => void;
  onUpdateControl: (payload: {
    mode?: "HDG" | "TWA";
    target_value?: number;
    sail_mode?: "AUTO" | "MANUAL";
    current_sail?: Boat["current_sail"];
  }) => Promise<void>;
}

const SAIL_ORDER: Boat["current_sail"][] = ["JIB", "LIGHT_JIB", "CODE_0", "GENNAKER", "SPI"];

function wrap360(v: number): number {
  return ((v % 360) + 360) % 360;
}

function clampTwa(v: number): number {
  return Math.max(-180, Math.min(180, v));
}

function polarXY(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
}

function compassArcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const s = polarXY(cx, cy, r, startDeg);
  const e = polarXY(cx, cy, r, endDeg);
  const span = wrap360(endDeg - startDeg);
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

export const CompassControl: React.FC<CompassControlProps> = ({
  boat,
  boatClass = "class40",
  highlightTarget = "none",
  recommendedSail,
  nextCheckpointName,
  onAimNextCheckpoint,
  onPreviewHeading,
  onUpdateControl,
}) => {
  const [localVal, setLocalVal] = useState<number>(boat.target_value);
  const [customTwa, setCustomTwa] = useState<string>(String(Math.round(boat.target_value)));
  const [showSailGuide, setShowSailGuide] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);
  const [pendingSail, setPendingSail] = useState<Boat["current_sail"] | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!draggingRef.current) {
      setLocalVal(boat.target_value);
      setCustomTwa(String(Math.round(boat.target_value)));
    }
  }, [boat.target_value, boat.mode]);

  const vmgAngles = useMemo(() => {
    const p = computePolarData(boatClass, Math.max(4, Math.round(boat.tws)), boat.twa, boat.speed);
    return { up: p.vmg_upwind.twa, down: p.vmg_downwind.twa };
  }, [boatClass, Math.round(boat.tws)]);

  const commitValue = async (mode: "HDG" | "TWA", val: number) => {
    const clean = mode === "HDG" ? Math.round(wrap360(val)) : Math.round(clampTwa(val));
    setLocalVal(clean);
    onPreviewHeading?.(null);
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
    if (boat.mode !== "HDG") return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ang = computeAngleFromPointer(e.clientX, e.clientY);
    if (ang !== null) {
      setLocalVal(ang);
      onPreviewHeading?.(ang);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current || boat.mode !== "HDG") return;
    const ang = computeAngleFromPointer(e.clientX, e.clientY);
    if (ang !== null) {
      setLocalVal(ang);
      onPreviewHeading?.(ang);
    }
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    void commitValue("HDG", localVal);
  };

  const displayHeading =
    boat.mode === "HDG" ? wrap360(localVal) : wrap360(boat.twd - localVal);

  const liveAbsTwa = Math.abs(computeSignedTwa(displayHeading, boat.twd));
  const headingZone: "nogo" | "vmg-up" | "vmg-down" | null =
    liveAbsTwa < 32
      ? "nogo"
      : Math.abs(liveAbsTwa - vmgAngles.up) <= 4.5
        ? "vmg-up"
        : Math.abs(liveAbsTwa - vmgAngles.down) <= 4.5
          ? "vmg-down"
          : null;

  const penaltyActive =
    boat.sail_penalty_until &&
    new Date(boat.sail_penalty_until).getTime() > new Date(boat.last_update).getTime();

  const absTwa = Math.abs(boat.twa);
  const optimalSail = bestSailFor(absTwa, boat.tws);
  const activeSailInfo = SAIL_INFO[boat.current_sail];

  // Preview calculation when user clicks a candidate sail before confirming
  const preview = pendingSail
    ? (() => {
        const info = SAIL_INFO[pendingSail];
        const base = polarSpeed(boatClass, absTwa, boat.tws);
        const curEff = sailEfficiency(boat.current_sail, absTwa, boat.tws);
        const newEff = sailEfficiency(pendingSail, absTwa, boat.tws);
        const curSpeed = Number((base * curEff).toFixed(1));
        const newSpeed = Number((base * newEff).toFixed(1));
        const penaltySpeed = Number((newSpeed * 0.7).toFixed(1));
        const delta = Number((newSpeed - curSpeed).toFixed(1));
        return { info, curSpeed, newSpeed, penaltySpeed, delta, isOptimal: pendingSail === optimalSail };
      })()
    : null;

  const tackSign = localVal < 0 ? -1 : 1;

  return (
    <div className="space-y-3">
      {boat.is_grounded && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs font-medium text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          Échoué / Zone glaces ! Virez vers le large pour vous dégager (vitesse 10 %).
        </div>
      )}

      {/* Cap libre vs Suivre le vent Mode Toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-ocean-900/90 p-1">
        <button
          type="button"
          onClick={() => void commitValue("HDG", boat.heading)}
          className={`min-h-[44px] rounded-lg text-xs font-bold transition ${
            highlightTarget === "wheel" && boat.mode === "TWA"
              ? "bg-amber-400 text-ocean-950 ring-2 ring-amber-200 animate-pulse"
              : boat.mode === "HDG"
                ? "bg-cyan-500 text-ocean-950 shadow"
                : "text-slate-300 hover:text-white"
          }`}
        >
          CAP LIBRE
        </button>
        <button
          type="button"
          onClick={() => void commitValue("TWA", boat.twa === 0 ? 45 : boat.twa)}
          className={`min-h-[44px] rounded-lg text-xs font-bold transition ${
            highlightTarget === "twa"
              ? "bg-amber-400 text-ocean-950 ring-4 ring-amber-300 animate-pulse shadow-[0_0_20px_rgba(251,191,36,0.85)]"
              : boat.mode === "TWA"
                ? "bg-amber-400 text-ocean-950 shadow"
                : "text-slate-300 hover:text-white"
          }`}
        >
          {highlightTarget === "twa" ? "👇 SUIVRE LE VENT" : "SUIVRE LE VENT"}
        </button>
      </div>

      {/* 1-click novice assist: aim straight (or best upwind tack) toward next gate */}
      {onAimNextCheckpoint && (
        <button
          type="button"
          onClick={onAimNextCheckpoint}
          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/12 px-3 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/20 active:scale-[0.98]"
          title="Orienter automatiquement le bateau vers la prochaine porte (évite le vent de face)"
        >
          <Target className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
          <span className="truncate">
            Viser : {nextCheckpointName || "prochaine porte"}
          </span>
        </button>
      )}

      {boat.mode === "HDG" ? (
        /* Geographic Compass Rose for Cap fixe mode with optimal & No-Go colored arcs */
        <div className="flex flex-col items-center">
          <svg
            ref={svgRef}
            viewBox="0 0 180 180"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className={`h-36 w-36 rounded-full touch-none select-none cursor-grab active:cursor-grabbing ${
              highlightTarget === "wheel"
                ? "ring-4 ring-amber-400 animate-pulse shadow-[0_0_24px_rgba(251,191,36,0.85)]"
                : ""
            }`}
          >
            <circle cx="90" cy="90" r="78" fill="#07162a" stroke="#1e3a5f" strokeWidth="2.5" />

            {/* No-Go Zone Arc (Red) */}
            <path
              d={compassArcPath(90, 90, 66, boat.twd - 32, boat.twd + 32)}
              fill="none"
              stroke="#f43f5e"
              strokeWidth="16"
              strokeOpacity="0.34"
            />
            {/* Optimal Upwind Arcs (Emerald) */}
            <path
              d={compassArcPath(90, 90, 66, boat.twd - vmgAngles.up - 6, boat.twd - vmgAngles.up + 6)}
              fill="none"
              stroke="#34d399"
              strokeWidth="10"
              strokeOpacity="0.58"
              strokeLinecap="round"
            />
            <path
              d={compassArcPath(90, 90, 66, boat.twd + vmgAngles.up - 6, boat.twd + vmgAngles.up + 6)}
              fill="none"
              stroke="#34d399"
              strokeWidth="10"
              strokeOpacity="0.58"
              strokeLinecap="round"
            />
            {/* Optimal Downwind Arcs (Amber) */}
            <path
              d={compassArcPath(90, 90, 66, boat.twd - vmgAngles.down - 6, boat.twd - vmgAngles.down + 6)}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="10"
              strokeOpacity="0.58"
              strokeLinecap="round"
            />
            <path
              d={compassArcPath(90, 90, 66, boat.twd + vmgAngles.down - 6, boat.twd + vmgAngles.down + 6)}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="10"
              strokeOpacity="0.58"
              strokeLinecap="round"
            />

            <circle cx="90" cy="90" r="56" fill="none" stroke="#122b49" strokeWidth="1" strokeDasharray="3 3" />

            <text x="90" y="24" textAnchor="middle" fill="#38bdf8" fontSize="11" fontWeight="bold">N</text>
            <text x="158" y="94" textAnchor="middle" fill="#94a3b8" fontSize="10">E</text>
            <text x="90" y="164" textAnchor="middle" fill="#94a3b8" fontSize="10">S</text>
            <text x="22" y="94" textAnchor="middle" fill="#94a3b8" fontSize="10">O</text>

            {/* Wind direction indicator */}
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
              {Math.round(wrap360(localVal))}°
            </text>
            <text x="90" y="102" textAnchor="middle" fill={headingZone === "nogo" ? "#fb7185" : headingZone === "vmg-up" ? "#34d399" : headingZone === "vmg-down" ? "#fbbf24" : "#64748b"} fontSize="7.2" fontWeight="bold">
              {headingZone === "nogo" ? "FACE VENT" : headingZone === "vmg-up" ? "OPT. ▲" : headingZone === "vmg-down" ? "OPT. ▼" : "CAP"}
            </text>
          </svg>
          <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-[9px] text-slate-400">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> Face vent</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Opt. Près ({vmgAngles.up}°)</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> Opt. Portant ({vmgAngles.down}°)</span>
          </div>
        </div>
      ) : (
        /* Clear Wind-Relative Selector for TWA mode (no confusing geographic compass wheel!) */
        <div className="space-y-2.5 rounded-xl border border-amber-400/30 bg-amber-500/5 p-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-amber-300">
                Angle bloqué par rapport au vent
              </div>
              <div className="text-[10px] text-slate-400">
                Le bateau tourne tout seul si le vent change (cap actuel : {Math.round(boat.heading)}°)
              </div>
            </div>
            <div className="rounded-lg bg-ocean-950 px-2.5 py-1 font-mono text-sm font-bold text-amber-300">
              {localVal > 0 ? `+${Math.round(localVal)}°` : `${Math.round(localVal)}°`}
            </div>
          </div>

          {/* Fixed-wind-at-top visual diagram */}
          <div className="flex items-center justify-center gap-4">
            <svg viewBox="0 0 120 120" className="h-24 w-24 shrink-0">
              {/* No-go cone at top */}
              <path d="M 60 60 L 34 18 A 48 48 0 0 1 86 18 Z" fill="rgba(251,113,133,0.22)" />
              <circle cx="60" cy="60" r="48" fill="none" stroke="#1e3a5f" strokeWidth="1.2" />
              {/* Fixed wind arrow coming from top */}
              <line x1="60" y1="6" x2="60" y2="24" stroke="#38bdf8" strokeWidth="2.2" />
              <polygon points="60,28 56,21 64,21" fill="#38bdf8" />
              {/* Boat rotated by -localVal relative to wind */}
              <g transform={`rotate(${-localVal} 60 60)`}>
                <path d="M 60 34 C 66 46 66 72 60 82 C 54 72 54 46 60 34 Z" fill="#f59e0b" stroke="#fff" strokeWidth="1.2" />
              </g>
            </svg>

            <div className="flex flex-1 flex-col gap-1.5">
              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: "Près", ang: 45 },
                  { label: "Travers", ang: 95 },
                  { label: "Portant", ang: 140 },
                ].map((preset) => (
                  <button
                    key={preset.ang}
                    type="button"
                    onClick={() => void commitValue("TWA", tackSign * preset.ang)}
                    className={`min-h-[38px] rounded-lg text-[10px] font-bold transition ${
                      Math.abs(Math.abs(localVal) - preset.ang) <= 10
                        ? "bg-amber-400 text-ocean-950"
                        : "bg-ocean-900 text-slate-300 hover:bg-ocean-800"
                    }`}
                  >
                    {preset.label}
                    <br />
                    {preset.ang}°
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void commitValue("TWA", -localVal || 45)}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-amber-400/40 bg-ocean-950 text-[11px] font-bold text-amber-200 hover:bg-amber-500/15"
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                Virer / Changer de bord ({localVal >= 0 ? "Tribord → Bâbord" : "Bâbord → Tribord"})
              </button>
            </div>
          </div>

          {/* Custom TWA degree input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number(customTwa);
              if (!Number.isNaN(parsed)) {
                void commitValue("TWA", parsed);
              }
            }}
            className="flex items-center gap-1.5 pt-1"
          >
            <label className="text-[10px] font-medium text-slate-400 shrink-0">
              Angle personnalisé (-180° à +180°) :
            </label>
            <input
              type="number"
              min={-180}
              max={180}
              value={customTwa}
              onChange={(e) => setCustomTwa(e.target.value)}
              className="min-h-[36px] w-20 rounded-lg border border-slate-700 bg-ocean-950 px-2 text-center font-mono text-xs font-bold text-white"
            />
            <button
              type="submit"
              className="min-h-[36px] rounded-lg bg-amber-400 px-3 text-xs font-bold text-ocean-950 hover:bg-amber-300"
            >
              OK
            </button>
          </form>
        </div>
      )}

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

      {/* Sail Selection with Situation Info & Preview/Confirmation */}
      <div
        className={`space-y-2 rounded-xl border bg-ocean-900/60 p-2.5 ${
          highlightTarget === "sails"
            ? "border-amber-400 ring-2 ring-amber-400/70 shadow-[0_0_20px_rgba(251,191,36,0.35)]"
            : "border-slate-800"
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Sailboat className="h-4 w-4 text-cyan-400" />
            <span>
              Voile : <strong className="text-cyan-300">{activeSailInfo.name}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setPendingSail(null);
              void onUpdateControl({ sail_mode: boat.sail_mode === "AUTO" ? "MANUAL" : "AUTO" });
            }}
            className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold transition ${
              boat.sail_mode === "AUTO"
                ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
            }`}
          >
            {boat.sail_mode === "AUTO" ? "AUTO" : "MANUEL"}
          </button>
        </div>

        {/* Active sail situation explanation + toggle all sails guide (hidden during preview to avoid scroll) */}
        {!pendingSail && (
          <div className="rounded-lg bg-ocean-950/75 px-2.5 py-1.5 text-[11px] text-slate-300">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-cyan-300">
                {activeSailInfo.idealAngle} • {activeSailInfo.idealWind}
              </span>
              <button
                type="button"
                onClick={() => setShowSailGuide((v) => !v)}
                className="shrink-0 text-[10px] font-semibold text-amber-300 hover:underline"
              >
                {showSailGuide ? "Masquer le guide" : "Voir toutes les voiles"}
              </button>
            </div>
            <div className="text-[10px] text-slate-400">{activeSailInfo.situation}</div>
          </div>
        )}

        {showSailGuide && (
          <div className="space-y-1.5 rounded-xl border border-slate-700/80 bg-ocean-950/95 p-2.5 text-[10px]">
            <div className="font-bold text-amber-300">
              Quand utiliser chaque voile ? (grand voilier hauturier)
            </div>
            {SAIL_ORDER.map((id) => {
              const s = SAIL_INFO[id];
              return (
                <div key={id} className="rounded-lg bg-ocean-900/70 p-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-white">{s.name}</span>
                    <span className="text-cyan-300">{s.idealAngle} • {s.idealWind}</span>
                  </div>
                  <div className="mt-0.5 text-slate-300">{s.situation}</div>
                </div>
              );
            })}
          </div>
        )}

        {penaltyActive && (
          <div className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-300">
            ⏱ Changement de voile en cours (-30 % vitesse pendant 5 min simulées)…
          </div>
        )}

        {/* 5 Sail buttons (clicking previews before confirming) */}
        <div className="grid grid-cols-5 gap-1">
          {SAIL_ORDER.map((id) => {
            const info = SAIL_INFO[id];
            const isCurrent = boat.current_sail === id;
            const isSelectedPreview = pendingSail === id;
            const isOpt = optimalSail === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (isCurrent) {
                    setPendingSail(null);
                  } else {
                    setPendingSail(isSelectedPreview ? null : id);
                  }
                }}
                className={`relative min-h-[42px] rounded-lg text-[10px] font-bold transition ${
                  isSelectedPreview
                    ? "bg-amber-400 text-ocean-950 ring-2 ring-amber-200"
                    : highlightTarget === "sails" && recommendedSail === id && !isCurrent
                      ? "bg-amber-400/30 text-amber-100 ring-2 ring-amber-400 animate-pulse"
                      : isCurrent
                        ? "bg-cyan-500 text-ocean-950"
                        : "bg-ocean-950/80 text-slate-300 hover:bg-ocean-800"
                }`}
              >
                {isOpt && !isCurrent && (
                  <span
                    title="Voile optimale pour ce vent"
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400"
                  />
                )}
                {info.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Preview & Confirmation Card BEFORE changing sail */}
        {preview && pendingSail && (
          <div className="space-y-2 rounded-xl border border-amber-400/45 bg-ocean-950/95 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-amber-300">
                Aperçu : {preview.info.name}
              </span>
              {preview.isOptimal && (
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  OPTIMALE
                </span>
              )}
            </div>

            <div className="text-[11px] text-slate-300">
              <strong>Usage :</strong> {preview.info.idealAngle}, {preview.info.idealWind}.{" "}
              <span className="text-slate-400">{preview.info.situation}</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-ocean-900/90 p-2 font-mono text-[11px]">
              <div>
                <div className="text-[9px] text-slate-400">Vitesse après changement</div>
                <div className="font-bold text-white">
                  {preview.curSpeed} →{" "}
                  <span className={preview.delta >= 0 ? "text-emerald-300" : "text-rose-300"}>
                    {preview.newSpeed} kt ({preview.delta >= 0 ? "+" : ""}
                    {preview.delta})
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-400">Pénalité 5 min (-30 %)</div>
                <div className="font-bold text-amber-300">{preview.penaltySpeed} kt</div>
              </div>
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  const chosen = pendingSail;
                  setPendingSail(null);
                  await onUpdateControl({ sail_mode: "MANUAL", current_sail: chosen });
                }}
                className="flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-500 text-xs font-bold text-ocean-950 hover:bg-emerald-400"
              >
                <Check className="h-4 w-4" /> Confirmer le changement
              </button>
              <button
                type="button"
                onClick={() => setPendingSail(null)}
                className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-700 px-3 text-xs text-slate-300 hover:bg-ocean-800"
              >
                <X className="h-4 w-4" /> Annuler
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="hidden text-center text-[10px] text-slate-500 md:block">
        <Compass className="mr-1 inline h-3 w-3" />
        Raccourcis clavier : ← / → (±1°), Shift + ← / → (±5°)
      </p>
    </div>
  );
};
