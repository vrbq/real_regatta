import React, { useEffect, useMemo, useRef, useState } from "react";
import { Lock, Sailboat, Target, Unlock } from "lucide-react";
import { computePolarData, computeSignedTwa, SAIL_INFO } from "../engine/sailing";
import type { TutorialHighlightTarget } from "../engine/tutorialMission";
import type { Boat } from "../types";

interface VrSteeringWheelProps {
  boat: Boat;
  boatClass?: string;
  compact?: boolean;
  previewStats?: { speedKt: number; dist12hNm: number } | null;
  highlightTarget?: TutorialHighlightTarget;
  onAimNextCheckpoint?: () => void;
  onUpdateControl: (payload: {
    mode?: "HDG" | "TWA";
    target_value?: number;
    sail_mode?: "AUTO" | "MANUAL";
    current_sail?: Boat["current_sail"];
  }) => Promise<void>;
  onPreviewHeading?: (hdg: number | null) => void;
  onOpenSails: () => void;
  onOpenTwaSheet?: () => void;
}

function wrap360(v: number): number {
  return ((v % 360) + 360) % 360;
}

function clampTwa(v: number): number {
  return Math.max(-180, Math.min(180, v));
}

function polarToCartesian(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
}

function describeCompassArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const s = polarToCartesian(cx, cy, r, startDeg);
  const e = polarToCartesian(cx, cy, r, endDeg);
  const span = wrap360(endDeg - startDeg);
  const largeArc = span > 180 ? 1 : 0;
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

export const VrSteeringWheel: React.FC<VrSteeringWheelProps> = ({
  boat,
  boatClass = "class40",
  compact = false,
  previewStats = null,
  highlightTarget = "none",
  onAimNextCheckpoint,
  onUpdateControl,
  onPreviewHeading,
  onOpenSails,
  onOpenTwaSheet,
}) => {
  const [liveHeading, setLiveHeading] = useState<number>(boat.heading);
  const draggingRef = useRef(false);
  const startAngleRef = useRef(0);
  const startHeadingRef = useRef(boat.heading);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!draggingRef.current) {
      setLiveHeading(boat.heading);
    }
  }, [boat.heading]);

  const vmgAngles = useMemo(() => {
    const p = computePolarData(boatClass, Math.max(4, Math.round(boat.tws)), boat.twa, boat.speed);
    return {
      up: p.vmg_upwind.twa,
      down: p.vmg_downwind.twa,
    };
  }, [boatClass, Math.round(boat.tws)]);

  const liveAbsTwa = Math.abs(computeSignedTwa(liveHeading, boat.twd));
  const headingZone: "nogo" | "vmg-up" | "vmg-down" | null =
    liveAbsTwa < 32
      ? "nogo"
      : Math.abs(liveAbsTwa - vmgAngles.up) <= 4.5
        ? "vmg-up"
        : Math.abs(liveAbsTwa - vmgAngles.down) <= 4.5
          ? "vmg-down"
          : null;

  const pointerAngle = (clientX: number, clientY: number): number => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const rect = svg.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    return wrap360((Math.atan2(dx, -dy) * 180) / Math.PI);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // Ignore taps inside the center sail button circle
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist < rect.width * 0.24) return;

    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    startAngleRef.current = pointerAngle(e.clientX, e.clientY);
    startHeadingRef.current = liveHeading;
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    const cur = pointerAngle(e.clientX, e.clientY);
    // Turning the compass wheel rotates heading live
    let delta = cur - startAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const nextHdg = wrap360(Math.round(startHeadingRef.current - delta));
    setLiveHeading(nextHdg);
    onPreviewHeading?.(nextHdg);
  };

  const commitHeading = (hdg: number) => {
    const cleanHdg = wrap360(Math.round(hdg));
    setLiveHeading(cleanHdg);
    onPreviewHeading?.(null);
    if (boat.mode === "TWA") {
      const signedTwa = clampTwa(Math.round(((boat.twd - cleanHdg + 540) % 360) - 180));
      void onUpdateControl({ mode: "TWA", target_value: signedTwa });
    } else {
      void onUpdateControl({ mode: "HDG", target_value: cleanHdg });
    }
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    commitHeading(liveHeading);
  };

  const nudge = (delta: number) => {
    commitHeading(liveHeading + delta);
  };

  const wheelSizeClass = compact ? "h-[132px] w-[132px]" : "h-[154px] w-[154px]";
  const sailInfo = SAIL_INFO[boat.current_sail];
  const tackLabel = boat.twa >= 0 ? "Trib." : "Bâb.";

  // Tick marks every 5°, major every 30°
  const ticks = [];
  for (let deg = 0; deg < 360; deg += 5) {
    const isMajor = deg % 30 === 0;
    const isMid = deg % 15 === 0;
    ticks.push({ deg, isMajor, isMid });
  }

  // Arcs relative to true wind direction on the rotating ring
  const twd = boat.twd;
  const noGoArc = describeCompassArc(100, 100, 74, twd - 32, twd + 32);
  const vmgUpStbd = describeCompassArc(100, 100, 74, twd - vmgAngles.up - 6, twd - vmgAngles.up + 6);
  const vmgUpPort = describeCompassArc(100, 100, 74, twd + vmgAngles.up - 6, twd + vmgAngles.up + 6);
  const vmgDnStbd = describeCompassArc(100, 100, 74, twd - vmgAngles.down - 6, twd - vmgAngles.down + 6);
  const vmgDnPort = describeCompassArc(100, 100, 74, twd + vmgAngles.down - 6, twd + vmgAngles.down + 6);
  const vmgDots = [
    { deg: twd - vmgAngles.up, color: "#34d399" },
    { deg: twd + vmgAngles.up, color: "#34d399" },
    { deg: twd - vmgAngles.down, color: "#fbbf24" },
    { deg: twd + vmgAngles.down, color: "#fbbf24" },
  ];

  return (
    <div className="pointer-events-none flex items-end gap-2">
      {/* Circular VR Compass Wheel */}
      <div className="pointer-events-auto relative flex flex-col items-center">
        {/* Heading pill + live VMG / No-Go indicator above wheel */}
        <div className="mb-1 flex items-center gap-1">
          <div className="flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-ocean-950/90 px-2 py-0.5 font-mono text-xs font-extrabold text-white shadow-lg backdrop-blur-md">
            <button
              type="button"
              onClick={() => nudge(-5)}
              aria-label="Cap -5 degrés"
              className="px-1 text-cyan-300 active:scale-90"
            >
              ‹
            </button>
            <span>{Math.round(liveHeading)}°</span>
            <button
              type="button"
              onClick={() => nudge(5)}
              aria-label="Cap +5 degrés"
              className="px-1 text-cyan-300 active:scale-90"
            >
              ›
            </button>
          </div>
          {previewStats && (
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[9px] font-extrabold shadow ${
                previewStats.speedKt < 3
                  ? "bg-rose-500/90 text-white"
                  : "bg-cyan-400/95 text-ocean-950"
              }`}
            >
              {previewStats.speedKt.toFixed(1)} nd • {Math.round(previewStats.dist12hNm)} MN/12h
            </span>
          )}
          {headingZone === "nogo" && (
            <span className="rounded-md bg-rose-500/90 px-1.5 py-0.5 text-[9px] font-extrabold text-white shadow">
              FACE VENT
            </span>
          )}
          {headingZone === "vmg-up" && (
            <span className="rounded-md bg-emerald-500/90 px-1.5 py-0.5 text-[9px] font-extrabold text-ocean-950 shadow">
              OPT. ▲
            </span>
          )}
          {headingZone === "vmg-down" && (
            <span className="rounded-md bg-amber-400/95 px-1.5 py-0.5 text-[9px] font-extrabold text-ocean-950 shadow">
              OPT. ▼
            </span>
          )}
        </div>

        <div
          className={`relative rounded-full ${wheelSizeClass} ${
            highlightTarget === "wheel"
              ? "ring-4 ring-amber-400 animate-pulse shadow-[0_0_28px_rgba(251,191,36,0.85)]"
              : ""
          }`}
        >
          {highlightTarget === "wheel" && (
            <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-ocean-950 shadow-lg">
              👇 Tournez ici
            </span>
          )}
          <svg
            ref={svgRef}
            viewBox="0 0 200 200"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing drop-shadow-2xl"
          >
            {/* Outer dark glass ring */}
            <circle
              cx="100"
              cy="100"
              r="94"
              fill="rgba(7, 22, 42, 0.88)"
              stroke="rgba(148, 163, 184, 0.65)"
              strokeWidth="2.5"
            />
            <circle
              cx="100"
              cy="100"
              r="54"
              fill="rgba(5, 13, 26, 0.92)"
              stroke="rgba(56, 189, 248, 0.35)"
              strokeWidth="1.5"
            />

            {/* Rotating compass dial (-liveHeading so current heading is always at TOP!) */}
            <g transform={`rotate(${-liveHeading} 100 100)`}>
              {/* No-Go Zone (Red) */}
              <path
                d={noGoArc}
                fill="none"
                stroke="#f43f5e"
                strokeWidth="26"
                strokeOpacity="0.34"
              />
              {/* Optimal VMG Upwind bands (Emerald) */}
              <path d={vmgUpStbd} fill="none" stroke="#34d399" strokeWidth="14" strokeOpacity="0.52" strokeLinecap="round" />
              <path d={vmgUpPort} fill="none" stroke="#34d399" strokeWidth="14" strokeOpacity="0.52" strokeLinecap="round" />
              {/* Optimal VMG Downwind bands (Amber) */}
              <path d={vmgDnStbd} fill="none" stroke="#fbbf24" strokeWidth="14" strokeOpacity="0.52" strokeLinecap="round" />
              <path d={vmgDnPort} fill="none" stroke="#fbbf24" strokeWidth="14" strokeOpacity="0.52" strokeLinecap="round" />

              {/* Exact VMG optimal dots */}
              {vmgDots.map((d, idx) => {
                const pt = polarToCartesian(100, 100, 62, d.deg);
                return <circle key={idx} cx={pt.x} cy={pt.y} r="3.2" fill={d.color} stroke="#050d1a" strokeWidth="1" />;
              })}

              {ticks.map(({ deg, isMajor, isMid }) => (
                <g key={deg} transform={`rotate(${deg} 100 100)`}>
                  <line
                    x1="100"
                    y1={isMajor ? 10 : isMid ? 13 : 16}
                    x2="100"
                    y2="24"
                    stroke={deg === 0 ? "#38bdf8" : isMajor ? "#e2e8f0" : "#64748b"}
                    strokeWidth={isMajor ? 2 : 1}
                  />
                  {isMajor && (
                    <text
                      x="100"
                      y="38"
                      textAnchor="middle"
                      fill={deg === 0 ? "#38bdf8" : "#cbd5e1"}
                      fontSize="11"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      {deg === 0 ? "N" : deg}
                    </text>
                  )}
                </g>
              ))}

              {/* True Wind Direction arrow on the rotating ring */}
              <g transform={`rotate(${boat.twd} 100 100)`}>
                <polygon points="100,4 94,18 106,18" fill="#38bdf8" />
              </g>
            </g>

            {/* Fixed top blue VR steering chevron handle */}
            <g>
              <path
                d="M 76 14 L 91 6 L 91 22 Z"
                fill="#0ea5e9"
                stroke="#e0f2fe"
                strokeWidth="1.2"
              />
              <path
                d="M 124 14 L 109 6 L 109 22 Z"
                fill="#0ea5e9"
                stroke="#e0f2fe"
                strokeWidth="1.2"
              />
              <circle cx="100" cy="14" r="6" fill="#ffffff" stroke="#0284c7" strokeWidth="2" />
            </g>
          </svg>

          {/* Center Sail Button (tapping opens Sail preview/selector!) */}
          <button
            type="button"
            onClick={onOpenSails}
            title="Changer de voile"
            className={`absolute left-1/2 top-1/2 flex h-[44%] w-[44%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border bg-slate-100/95 text-ocean-950 shadow-inner transition active:scale-95 ${
              highlightTarget === "sails"
                ? "border-amber-400 ring-4 ring-amber-400 animate-pulse shadow-[0_0_24px_rgba(251,191,36,0.9)]"
                : "border-cyan-400/50"
            }`}
          >
            <Sailboat className="h-5 w-5 text-sky-600" />
            <span className="mt-0.5 text-[9px] font-extrabold leading-none">
              {sailInfo.shortLabel}
            </span>
          </button>
        </div>
      </div>

      {/* Adjacent VR-Style Wind-Lock & Speed/Wind Pills */}
      <div className="pointer-events-auto mb-1 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (boat.mode === "TWA") {
              void onUpdateControl({ mode: "HDG", target_value: Math.round(boat.heading) });
            } else {
              void onUpdateControl({
                mode: "TWA",
                target_value: Math.round(boat.twa === 0 ? 45 : boat.twa),
              });
            }
          }}
          title={boat.mode === "TWA" ? "Déverrouiller l'angle au vent (passer en Cap fixe)" : "Verrouiller l'angle au vent (mode Vent fixe)"}
          className={`relative flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 font-mono text-[11px] font-bold shadow-lg backdrop-blur-md transition active:scale-95 ${
            highlightTarget === "twa"
              ? "border-amber-300 bg-amber-400/30 text-amber-100 ring-4 ring-amber-400 animate-pulse shadow-[0_0_24px_rgba(251,191,36,0.9)]"
              : boat.mode === "TWA"
                ? "border-amber-400 bg-amber-400/20 text-amber-200"
                : "border-slate-700 bg-ocean-950/88 text-slate-200"
          }`}
        >
          {highlightTarget === "twa" && (
            <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 px-2 py-0.5 font-sans text-[9px] font-extrabold text-ocean-950 shadow">
              👇 Vent fixe
            </span>
          )}
          {boat.mode === "TWA" ? <Lock className="h-3.5 w-3.5 text-amber-300" /> : <Unlock className="h-3.5 w-3.5 text-slate-400" />}
          <span>
            {Math.abs(Math.round(boat.twa))}° {tackLabel}
          </span>
        </button>

        {onAimNextCheckpoint && (
          <button
            type="button"
            onClick={onAimNextCheckpoint}
            title="Viser automatiquement la prochaine porte"
            className="flex min-h-[38px] items-center gap-1 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-2.5 text-[11px] font-bold text-emerald-200 shadow-lg backdrop-blur-md active:scale-95"
          >
            <Target className="h-3.5 w-3.5 text-emerald-300" />
            <span>Porte</span>
          </button>
        )}

        {onOpenTwaSheet && (
          <button
            type="button"
            onClick={onOpenTwaSheet}
            className="min-h-[38px] rounded-xl border border-slate-700 bg-ocean-950/88 px-2.5 text-[11px] font-bold text-cyan-300 shadow-lg backdrop-blur-md active:scale-95"
          >
            ±°
          </button>
        )}

        {/* Compact Wind & Speed pills shown next to wheel in Landscape */}
        {compact && (
          <>
            <div className="flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-800 bg-ocean-950/88 px-2.5 font-mono text-[11px] font-bold text-sky-300 shadow-lg backdrop-blur-md">
              💨 {boat.tws.toFixed(1)} nd
            </div>
            <div className="flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-800 bg-ocean-950/88 px-2.5 font-mono text-[11px] font-bold text-cyan-300 shadow-lg backdrop-blur-md">
              ⛵ {boat.speed.toFixed(1)} nd
            </div>
          </>
        )}
      </div>
    </div>
  );
};
