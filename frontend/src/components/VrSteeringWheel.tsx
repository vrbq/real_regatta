import React, { useEffect, useRef, useState } from "react";
import { Lock, Sailboat, Unlock } from "lucide-react";
import { SAIL_INFO } from "../engine/sailing";
import type { Boat } from "../types";

interface VrSteeringWheelProps {
  boat: Boat;
  compact?: boolean;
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

export const VrSteeringWheel: React.FC<VrSteeringWheelProps> = ({
  boat,
  compact = false,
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

  return (
    <div className="pointer-events-none flex items-end gap-2">
      {/* Circular VR Compass Wheel */}
      <div className="pointer-events-auto relative flex flex-col items-center">
        {/* Heading pill above wheel (like VR's 247° badge) */}
        <div className="mb-1 flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-ocean-950/90 px-2 py-0.5 font-mono text-xs font-extrabold text-white shadow-lg backdrop-blur-md">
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

        <div className={`relative ${wheelSizeClass}`}>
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
            className="absolute left-1/2 top-1/2 flex h-[44%] w-[44%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-cyan-400/50 bg-slate-100/95 text-ocean-950 shadow-inner transition active:scale-95"
          >
            <Sailboat className="h-5 w-5 text-sky-600" />
            <span className="mt-0.5 text-[9px] font-extrabold leading-none">
              {sailInfo.shortLabel}
            </span>
          </button>
        </div>
      </div>

      {/* Adjacent VR-Style TWA Lock & Speed/Wind Pills (especially crisp in Landscape!) */}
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
          title={boat.mode === "TWA" ? "Déverrouiller l'angle au vent (passer en Cap fixe)" : "Verrouiller l'angle au vent (mode TWA)"}
          className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-2.5 font-mono text-[11px] font-bold shadow-lg backdrop-blur-md transition active:scale-95 ${
            boat.mode === "TWA"
              ? "border-amber-400 bg-amber-400/20 text-amber-200"
              : "border-slate-700 bg-ocean-950/88 text-slate-200"
          }`}
        >
          {boat.mode === "TWA" ? <Lock className="h-3.5 w-3.5 text-amber-300" /> : <Unlock className="h-3.5 w-3.5 text-slate-400" />}
          <span>
            {Math.abs(Math.round(boat.twa))}° {tackLabel}
          </span>
        </button>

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
              💨 {boat.tws.toFixed(1)} kt
            </div>
            <div className="flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-800 bg-ocean-950/88 px-2.5 font-mono text-[11px] font-bold text-cyan-300 shadow-lg backdrop-blur-md">
              ⛵ {boat.speed.toFixed(1)} kt
            </div>
          </>
        )}
      </div>
    </div>
  );
};
