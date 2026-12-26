import React, { useEffect, useState } from "react";
import {
  Activity,
  Check,
  Clock,
  Compass,
  FlipHorizontal2,
  Sailboat,
  Trophy,
  X,
} from "lucide-react";
import type { RouteWaypoint } from "../engine/navigationTools";
import { bestSailFor, polarSpeed, SAIL_INFO, sailEfficiency } from "../engine/sailing";
import type { TutorialHighlightTarget } from "../engine/tutorialMission";
import type { Boat, PolarData, ScheduledOrder } from "../types";
import { LeaderboardPanel } from "./LeaderboardPanel";
import { OrdersPanel } from "./OrdersPanel";
import { PolarChart } from "./PolarChart";

export type MobilePanel = "none" | "steer" | "sails" | "polar" | "orders" | "fleet";

interface MobileNavDockProps {
  boat: Boat | null;
  boatClass: string;
  fleet: Boat[];
  totalCheckpoints: number;
  polar: PolarData | null;
  orders: ScheduledOrder[];
  routeWaypoints?: RouteWaypoint[];
  highlightTarget?: TutorialHighlightTarget;
  recommendedSail?: Boat["current_sail"];
  isOnlineMode: boolean;
  pickingWaypoint: boolean;
  pickedCoords: { lat: number; lon: number } | null;
  activePanel: MobilePanel;
  onChangePanel: (panel: MobilePanel) => void;
  onUpdateControl: (payload: {
    mode?: "HDG" | "TWA";
    target_value?: number;
    sail_mode?: "AUTO" | "MANUAL";
    current_sail?: Boat["current_sail"];
  }) => Promise<void>;
  onStartPickWaypoint: () => void;
  onStartRouteEdit?: () => void;
  onClearRouteWaypoints?: () => void;
  onCreateOrder: (payload: {
    order_type: "TIME" | "WAYPOINT";
    execute_at?: string;
    waypoint_lat?: number;
    waypoint_lon?: number;
    mode: "HDG" | "TWA";
    target_value: number;
  }) => Promise<void>;
  onDeleteOrder: (orderId: number) => Promise<void>;
  onFocusBoat: (boat: Boat) => void;
  onJoinOnline?: () => void;
  hideBottomBar?: boolean;
}

const SAIL_ORDER: Boat["current_sail"][] = ["JIB", "LIGHT_JIB", "CODE_0", "GENNAKER", "SPI"];

function wrap360(v: number): number {
  return ((v % 360) + 360) % 360;
}

function clampTwa(v: number): number {
  return Math.max(-180, Math.min(180, v));
}

export const MobileNavDock: React.FC<MobileNavDockProps> = ({
  boat,
  boatClass,
  fleet,
  totalCheckpoints,
  polar,
  orders,
  routeWaypoints = [],
  highlightTarget = "none",
  recommendedSail,
  isOnlineMode,
  pickingWaypoint,
  pickedCoords,
  activePanel,
  onChangePanel,
  onUpdateControl,
  onStartPickWaypoint,
  onStartRouteEdit,
  onClearRouteWaypoints,
  onCreateOrder,
  onDeleteOrder,
  onFocusBoat,
  onJoinOnline,
  hideBottomBar = false,
}) => {
  const [pendingSail, setPendingSail] = useState<Boat["current_sail"] | null>(null);
  const [customTwa, setCustomTwa] = useState<string>(boat ? String(Math.round(boat.target_value)) : "90");

  useEffect(() => {
    if (boat) setCustomTwa(String(Math.round(boat.target_value)));
  }, [boat?.target_value, boat?.mode]);

  const togglePanel = (p: MobilePanel) => {
    setPendingSail(null);
    onChangePanel(activePanel === p ? "none" : p);
  };

  const nudge = (delta: number) => {
    if (!boat) return;
    const next =
      boat.mode === "HDG"
        ? Math.round(wrap360(boat.target_value + delta))
        : Math.round(clampTwa(boat.target_value + delta));
    void onUpdateControl({ mode: boat.mode, target_value: next });
  };

  const absTwa = boat ? Math.abs(boat.twa) : 0;
  const optimalSail = boat ? bestSailFor(absTwa, boat.tws) : "JIB";
  const tackSign = boat && boat.target_value < 0 ? -1 : 1;

  const sailPreview =
    boat && pendingSail
      ? (() => {
          const info = SAIL_INFO[pendingSail];
          const base = polarSpeed(boatClass, absTwa, boat.tws);
          const curSpeed = Number((base * sailEfficiency(boat.current_sail, absTwa, boat.tws)).toFixed(1));
          const newSpeed = Number((base * sailEfficiency(pendingSail, absTwa, boat.tws)).toFixed(1));
          const penaltySpeed = Number((newSpeed * 0.7).toFixed(1));
          const delta = Number((newSpeed - curSpeed).toFixed(1));
          return { info, curSpeed, newSpeed, penaltySpeed, delta, isOptimal: pendingSail === optimalSail };
        })()
      : null;

  return (
    <div
      className={`pointer-events-none fixed z-30 flex flex-col ${
        hideBottomBar
          ? "bottom-2 left-1/2 w-[92vw] max-w-md -translate-x-1/2"
          : "inset-x-0 bottom-0"
      }`}
    >
      {/* Compact Floating Navigation Panels (zero-scroll layout) */}
      {activePanel !== "none" && (
        <div
          className={`pointer-events-auto mx-2 mb-2 overflow-y-auto rounded-2xl border border-cyan-500/35 bg-ocean-950/94 p-2.5 shadow-2xl backdrop-blur-md ${
            hideBottomBar ? "max-h-[82dvh]" : "max-h-[62dvh]"
          }`}
        >
          {!boat && activePanel !== "fleet" ? (
            <div className="space-y-2.5 text-center">
              <p className="text-xs text-slate-300">
                Prenez le départ pour débloquer la barre et les voiles.
              </p>
              {onJoinOnline && (
                <button
                  type="button"
                  onClick={onJoinOnline}
                  className="min-h-[44px] w-full rounded-xl bg-emerald-500 text-xs font-bold text-ocean-950"
                >
                  Prendre le départ
                </button>
              )}
            </div>
          ) : activePanel === "steer" && boat ? (
            /* VR-Style Compact Steering Bar — map & orange projection stay visible right above! */
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-ocean-900 p-1">
                  <button
                    type="button"
                    onClick={() => void onUpdateControl({ mode: "HDG", target_value: Math.round(boat.heading) })}
                    className={`min-h-[38px] rounded-lg text-[11px] font-bold transition ${
                      boat.mode === "HDG" ? "bg-cyan-500 text-ocean-950" : "text-slate-300"
                    }`}
                  >
                    CAP FIXE ({Math.round(boat.heading)}°)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateControl({
                        mode: "TWA",
                        target_value: Math.round(boat.twa === 0 ? 45 : boat.twa),
                      })
                    }
                    className={`min-h-[38px] rounded-lg text-[11px] font-bold transition ${
                      boat.mode === "TWA" ? "bg-amber-400 text-ocean-950" : "text-slate-300"
                    }`}
                  >
                    VENT FIXE ({boat.twa > 0 ? "+" : ""}
                    {Math.round(boat.twa)}°)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onChangePanel("none")}
                  aria-label="Fermer la barre"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ocean-900 text-slate-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Big thumb steering buttons: -10 / -1 / +1 / +10 */}
              <div className="grid grid-cols-4 gap-1.5">
                {[-10, -1, 1, 10].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => nudge(d)}
                    className="min-h-[48px] rounded-xl border border-slate-700 bg-ocean-900 font-mono text-base font-extrabold text-white active:scale-95 active:border-cyan-400 active:bg-cyan-500/20"
                  >
                    {d > 0 ? `+${d}°` : `${d}°`}
                  </button>
                ))}
              </div>

              {/* TWA quick presets + Tack flip + Custom angle */}
              {boat.mode === "TWA" && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-4 gap-1">
                    {[
                      { label: "Près 45°", ang: 45 },
                      { label: "Trav. 95°", ang: 95 },
                      { label: "Port. 140°", ang: 140 },
                    ].map((p) => (
                      <button
                        key={p.ang}
                        type="button"
                        onClick={() => void onUpdateControl({ mode: "TWA", target_value: tackSign * p.ang })}
                        className={`min-h-[40px] rounded-lg text-[10px] font-bold ${
                          Math.abs(Math.abs(boat.target_value) - p.ang) <= 10
                            ? "bg-amber-400 text-ocean-950"
                            : "bg-ocean-900 text-slate-300"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => void onUpdateControl({ mode: "TWA", target_value: -boat.target_value || 45 })}
                      className="flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 text-[10px] font-bold text-amber-200"
                    >
                      <FlipHorizontal2 className="h-3.5 w-3.5" /> Virer
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = Number(customTwa);
                      if (!Number.isNaN(v)) void onUpdateControl({ mode: "TWA", target_value: v });
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <span className="text-[10px] text-slate-400">Angle TWA :</span>
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      value={customTwa}
                      onChange={(e) => setCustomTwa(e.target.value)}
                      className="min-h-[36px] w-20 rounded-lg border border-slate-700 bg-ocean-900 px-2 text-center font-mono text-xs font-bold text-white"
                    />
                    <button
                      type="submit"
                      className="min-h-[36px] rounded-lg bg-amber-400 px-3 text-xs font-bold text-ocean-950"
                    >
                      OK
                    </button>
                  </form>
                </div>
              )}
            </div>
          ) : activePanel === "sails" && boat ? (
            /* VR-Style Compact Sail Bar with Situation + Preview & Confirm */
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-white">
                  Voile : <span className="text-cyan-300">{SAIL_INFO[boat.current_sail].name}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingSail(null);
                      void onUpdateControl({
                        sail_mode: boat.sail_mode === "AUTO" ? "MANUAL" : "AUTO",
                      });
                    }}
                    className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-bold ${
                      boat.sail_mode === "AUTO"
                        ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                        : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                    }`}
                  >
                    {boat.sail_mode === "AUTO" ? "AUTO" : "MANUEL"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangePanel("none")}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-ocean-900 text-slate-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {!pendingSail && (
                <div className="rounded-lg bg-ocean-900/80 px-2.5 py-1.5 text-[11px] text-slate-300">
                  <span className="font-semibold text-cyan-300">
                    {SAIL_INFO[boat.current_sail].idealAngle} • {SAIL_INFO[boat.current_sail].idealWind}
                  </span>
                  <div className="text-[10px] text-slate-400">{SAIL_INFO[boat.current_sail].situation}</div>
                </div>
              )}

              <div className="grid grid-cols-5 gap-1">
                {SAIL_ORDER.map((id) => {
                  const isCur = boat.current_sail === id;
                  const isPrev = pendingSail === id;
                  const isOpt = optimalSail === id;
                  const isGuided = highlightTarget === "sails" && recommendedSail === id && !isCur;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPendingSail(isCur || isPrev ? null : id)}
                      className={`relative min-h-[42px] rounded-xl text-[10px] font-bold ${
                        isPrev
                          ? "bg-amber-400 text-ocean-950 ring-2 ring-amber-200"
                          : isGuided
                            ? "bg-amber-400/30 text-amber-100 ring-2 ring-amber-400 animate-pulse"
                            : isCur
                              ? "bg-cyan-500 text-ocean-950"
                              : "bg-ocean-900 text-slate-300"
                      }`}
                    >
                      {isOpt && !isCur && (
                        <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      )}
                      {SAIL_INFO[id].shortLabel}
                    </button>
                  );
                })}
              </div>

              {sailPreview && pendingSail && (
                <div className="space-y-1.5 rounded-xl border border-amber-400/45 bg-ocean-900/95 p-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold text-amber-300">
                      {sailPreview.info.name} • {sailPreview.info.idealAngle}
                    </span>
                    {sailPreview.isOptimal && (
                      <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                        OPTIMALE
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-ocean-950 px-2 py-1 font-mono text-[11px]">
                    <span>
                      {sailPreview.curSpeed} →{" "}
                      <strong className={sailPreview.delta >= 0 ? "text-emerald-300" : "text-rose-300"}>
                        {sailPreview.newSpeed} nd ({sailPreview.delta >= 0 ? "+" : ""}
                        {sailPreview.delta})
                      </strong>
                    </span>
                    <span className="text-[10px] text-amber-300">5m (-30%): {sailPreview.penaltySpeed} nd</span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const chosen = pendingSail;
                        setPendingSail(null);
                        await onUpdateControl({ sail_mode: "MANUAL", current_sail: chosen });
                        if (highlightTarget === "sails") onChangePanel("none");
                      }}
                      className={`flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-500 text-xs font-bold text-ocean-950 ${
                        highlightTarget === "sails" ? "ring-2 ring-amber-300 animate-pulse" : ""
                      }`}
                    >
                      <Check className="h-4 w-4" /> Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingSail(null)}
                      className="min-h-[38px] rounded-lg border border-slate-700 px-3 text-xs text-slate-300"
                    >
                      Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : activePanel === "polar" ? (
            <div className="space-y-2">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onChangePanel("none")}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-ocean-900 text-slate-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <PolarChart
                polar={polar}
                onSelectVmgTwa={(twa) => void onUpdateControl({ mode: "TWA", target_value: twa })}
              />
            </div>
          ) : activePanel === "orders" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Ordres programmés</span>
                <button
                  type="button"
                  onClick={() => onChangePanel("none")}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-ocean-900 text-slate-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {isOnlineMode ? (
                <OrdersPanel
                  orders={orders}
                  pickingWaypoint={pickingWaypoint}
                  pickedCoords={pickedCoords}
                  onStartPickWaypoint={() => {
                    onStartPickWaypoint();
                    onChangePanel("none");
                  }}
                  onCreateOrder={onCreateOrder}
                  onDeleteOrder={onDeleteOrder}
                />
              ) : onStartRouteEdit ? (
                <div className="space-y-2 text-xs text-slate-300">
                  <p className="text-[11px] text-slate-400">
                    Enchaînez plusieurs waypoints (W1, W2…) sur la carte pour piloter votre voilier automatiquement.
                  </p>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onStartRouteEdit();
                        onChangePanel("none");
                      }}
                      className="min-h-[40px] flex-1 rounded-xl bg-purple-400 text-xs font-bold text-ocean-950"
                    >
                      Tracer sur la carte ({routeWaypoints.length} WP)
                    </button>
                    {routeWaypoints.length > 0 && onClearRouteWaypoints && (
                      <button
                        type="button"
                        onClick={onClearRouteWaypoints}
                        className="min-h-[40px] rounded-xl border border-rose-500/40 px-3 text-xs font-bold text-rose-300"
                      >
                        Effacer
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Les ordres programmés sont actifs en mode Solo et En ligne.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onChangePanel("none")}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-ocean-900 text-slate-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <LeaderboardPanel
                fleet={fleet}
                myBoatId={boat?.id ?? null}
                totalCheckpoints={totalCheckpoints}
                onFocusBoat={(b) => {
                  onFocusBoat(b);
                  onChangePanel("none");
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* VR-Style Bottom Thumb Dock (Portrait Mobile) */}
      {!hideBottomBar && (
        <nav className="pointer-events-auto grid grid-cols-5 gap-1 border-t border-cyan-500/25 bg-ocean-950/95 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-md">
        {[
          {
            id: "steer" as const,
            label: boat ? `${Math.round(boat.heading)}°` : "Barre",
            sub: boat?.mode === "TWA" ? "Vent" : "Cap",
            icon: <Compass className="h-4 w-4" />,
          },
          {
            id: "sails" as const,
            label: boat ? SAIL_INFO[boat.current_sail].shortLabel : "Voiles",
            sub: boat?.sail_mode === "AUTO" ? "Auto" : "Man.",
            icon: <Sailboat className="h-4 w-4" />,
          },
          {
            id: "polar" as const,
            label: "Polaire",
            sub: "Allure",
            icon: <Activity className="h-4 w-4" />,
          },
          {
            id: "orders" as const,
            label: "Route",
            sub:
              orders.filter((o) => !o.executed).length > 0
                ? `${orders.filter((o) => !o.executed).length}`
                : routeWaypoints.length > 0
                  ? `${routeWaypoints.length} pt${routeWaypoints.length > 1 ? "s" : ""}`
                  : "Auto",
            icon: <Clock className="h-4 w-4" />,
          },
          {
            id: "fleet" as const,
            label: "Flotte",
            sub: boat?.rank ? `#${boat.rank}` : `${fleet.length}`,
            icon: <Trophy className="h-4 w-4" />,
          },
        ].map((btn) => {
          const isOpen = activePanel === btn.id;
          const isHighlighted = highlightTarget === "sails" && btn.id === "sails" && !isOpen;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => togglePanel(btn.id)}
              className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl transition active:scale-95 ${
                isHighlighted
                  ? "bg-amber-400 text-ocean-950 ring-2 ring-amber-200 animate-pulse shadow-lg shadow-amber-400/40"
                  : isOpen
                    ? "bg-cyan-500 text-ocean-950 shadow-lg shadow-cyan-500/25"
                    : "bg-ocean-900/70 text-slate-300"
              }`}
            >
              {btn.icon}
              <span className="mt-0.5 text-[10px] font-bold leading-none">{btn.label}</span>
              <span
                className={`text-[9px] leading-tight ${
                  isOpen ? "text-ocean-950/80" : "text-slate-400"
                }`}
              >
                {btn.sub}
              </span>
            </button>
          );
        })}
        </nav>
      )}
    </div>
  );
};
