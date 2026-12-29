import React, { useState } from "react";
import { Check, CloudRain, Navigation, Ruler, Snowflake, Trash2, Undo2, Wrench, X } from "lucide-react";
import {
  computeRouteChainDistanceNm,
  computeRulerMetrics,
  formatEtaHours,
  type GeoPoint,
  type RouteWaypoint,
} from "../engine/navigationTools";
import type { ViewportLayout } from "../hooks/useViewportLayout";
import type { Boat } from "../types";

export type MapToolMode = "none" | "ruler" | "route";

interface MapToolsBarProps {
  layout: ViewportLayout;
  toolMode: MapToolMode;
  onChangeToolMode: (mode: MapToolMode) => void;
  boat: Boat | null;
  rulerPoints: GeoPoint[];
  onStartRulerFromBoat: () => void;
  onUndoRulerPoint: () => void;
  onClearRuler: () => void;
  routeWaypoints: RouteWaypoint[];
  canEditRoute: boolean;
  onUndoRouteWaypoint: () => void;
  onClearRouteWaypoints: () => void;
  showIsobars: boolean;
  onToggleIsobars: () => void;
  showIsobarToggle: boolean;
  showIceZone: boolean;
  onToggleIceZone: () => void;
  isIceZoneRelevant: boolean;
  portraitTopClass?: string;
}

export const MapToolsBar: React.FC<MapToolsBarProps> = ({
  layout,
  toolMode,
  onChangeToolMode,
  boat,
  rulerPoints,
  onStartRulerFromBoat,
  onUndoRulerPoint,
  onClearRuler,
  routeWaypoints,
  canEditRoute,
  onUndoRouteWaypoint,
  onClearRouteWaypoints,
  showIsobars,
  onToggleIsobars,
  showIsobarToggle,
  showIceZone,
  onToggleIceZone,
  isIceZoneRelevant,
  portraitTopClass = "top-[104px]",
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const isDesktop = layout === "desktop";
  const isLandscape = layout === "landscape-mobile";
  const isPortrait = layout === "portrait-mobile";

  const refSpeed = boat ? Math.max(4, boat.speed || 10) : 10;
  const rulerMetrics = computeRulerMetrics(rulerPoints, refSpeed);
  const routeDistNm = boat ? computeRouteChainDistanceNm(boat.lat, boat.lon, routeWaypoints) : 0;

  const toggleTool = (target: MapToolMode) => {
    onChangeToolMode(toolMode === target ? "none" : target);
    setMenuOpen(false);
  };

  // Position of the single compact "Outils" button per viewport layout
  const toolbarPosClass = isDesktop
    ? "left-[368px] top-20"
    : isLandscape
      ? "left-2 top-[54px]"
      : `left-2 ${portraitTopClass}`;

  // Position of the active tool info pill (Ruler / Route) per viewport layout
  const bannerPosClass = isDesktop
    ? "left-[368px] top-[132px]"
    : isLandscape
      ? "left-[110px] top-[54px] right-2"
      : `left-2 right-2 ${portraitTopClass} mt-12`;

  const hasActiveTool = toolMode !== "none" || routeWaypoints.length > 0;

  return (
    <>
      {/* Single Collapsible "Outils" Button + Popover Menu (keeps map clean & novice-friendly!) */}
      <div className={`pointer-events-auto fixed z-20 ${toolbarPosClass}`}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          title="Outils de carte (règle, tracer une route, météo)"
          aria-label="Outils de carte"
          className={`flex min-h-[38px] items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-xs font-bold shadow-xl backdrop-blur-md transition active:scale-95 ${
            menuOpen || hasActiveTool
              ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
              : "border-slate-700/80 bg-ocean-950/88 text-slate-200 hover:border-cyan-400/50"
          }`}
        >
          <Wrench className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          <span>Outils</span>
          {routeWaypoints.length > 0 && (
            <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-purple-400 px-1 font-mono text-[9px] font-extrabold text-ocean-950">
              {routeWaypoints.length}
            </span>
          )}
        </button>

        {menuOpen && (
          <div className="mt-1.5 w-52 space-y-1 rounded-2xl border border-cyan-500/30 bg-ocean-950/96 p-1.5 shadow-2xl backdrop-blur-md">
            <button
              type="button"
              onClick={() => toggleTool("ruler")}
              className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-xs font-semibold transition ${
                toolMode === "ruler"
                  ? "bg-sky-400 text-ocean-950 font-bold"
                  : "text-slate-200 hover:bg-ocean-900"
              }`}
            >
              <Ruler className="h-4 w-4 shrink-0 text-sky-400" />
              <div className="min-w-0">
                <div>Mesurer (Règle)</div>
                <div className="text-[10px] opacity-75">Distance et temps estimé</div>
              </div>
            </button>

            {canEditRoute && (
              <button
                type="button"
                onClick={() => toggleTool("route")}
                className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-xs font-semibold transition ${
                  toolMode === "route"
                    ? "bg-purple-400 text-ocean-950 font-bold"
                    : "text-slate-200 hover:bg-ocean-900"
                }`}
              >
                <Navigation className="h-4 w-4 shrink-0 text-purple-400" />
                <div className="min-w-0">
                  <div>
                    Tracer une route{routeWaypoints.length > 0 ? ` (${routeWaypoints.length})` : ""}
                  </div>
                  <div className="text-[10px] opacity-75">Placer des étapes sur la carte</div>
                </div>
              </button>
            )}

            {showIsobarToggle && (
              <button
                type="button"
                onClick={() => {
                  onToggleIsobars();
                  setMenuOpen(false);
                }}
                className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-2.5 text-left text-xs font-semibold transition ${
                  showIsobars
                    ? "bg-cyan-500/20 text-cyan-200"
                    : "text-slate-300 hover:bg-ocean-900"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <CloudRain className="h-4 w-4 shrink-0 text-cyan-400" />
                  <span>Dépressions (D / A)</span>
                </span>
                <span className="text-[10px] font-bold">{showIsobars ? "ON" : "OFF"}</span>
              </button>
            )}

            {(isIceZoneRelevant || showIceZone) && (
              <button
                type="button"
                onClick={() => {
                  onToggleIceZone();
                  setMenuOpen(false);
                }}
                className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-2.5 text-left text-xs font-semibold transition ${
                  showIceZone
                    ? "bg-rose-500/20 text-rose-200"
                    : "text-slate-300 hover:bg-ocean-900"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Snowflake className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>Zone des glaces</span>
                </span>
                <span className="text-[10px] font-bold">{showIceZone ? "ON" : "OFF"}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Active Ruler Floating HUD Pill */}
      {toolMode === "ruler" && (
        <div
          className={`pointer-events-auto fixed z-30 flex flex-wrap items-center gap-1.5 rounded-2xl border border-sky-400/60 bg-ocean-950/94 px-2.5 py-1.5 text-xs shadow-2xl backdrop-blur-md ${bannerPosClass}`}
        >
            <span className="font-bold text-sky-300">📏 Règle</span>
          {rulerPoints.length < 2 ? (
            <span className="text-[11px] text-slate-300">
              {rulerPoints.length === 0
                ? "Touchez la carte pour mesurer"
                : "Touchez un 2e point"}
            </span>
          ) : (
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold">
              <span className="text-white">{rulerMetrics.totalNm} MN</span>
              {rulerMetrics.lastBearingDeg !== null && (
                <span className="text-amber-300">Cap {rulerMetrics.lastBearingDeg}°</span>
              )}
              <span className="text-emerald-300">
                ~{formatEtaHours(rulerMetrics.totalEtaHours)}
              </span>
            </div>
          )}

          <div className="ml-auto flex items-center gap-1">
            {boat && rulerPoints.length === 0 && (
              <button
                type="button"
                onClick={onStartRulerFromBoat}
                className="min-h-[30px] rounded-lg bg-sky-500/20 px-2 text-[10px] font-bold text-sky-200 hover:bg-sky-500/30"
              >
                {isPortrait ? "Bateau" : "Depuis mon bateau"}
              </button>
            )}
            {rulerPoints.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onUndoRulerPoint}
                  title="Annuler dernier point"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-ocean-900 text-slate-300 hover:text-white"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onClearRuler}
                  title="Effacer la mesure"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-ocean-900 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                onClearRuler();
                onChangeToolMode("none");
              }}
              aria-label="Fermer la règle"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-ocean-900 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Active Multi-Waypoint Route Floating HUD Pill */}
      {toolMode === "route" && (
        <div
          className={`pointer-events-auto fixed z-30 flex flex-wrap items-center gap-1.5 rounded-2xl border border-purple-400/60 bg-ocean-950/94 px-2.5 py-1.5 text-xs shadow-2xl backdrop-blur-md ${bannerPosClass}`}
        >
          <span className="font-bold text-purple-300">🧭 Route</span>
          {routeWaypoints.length === 0 ? (
            <span className="text-[11px] text-slate-300">
              Touchez la carte pour poser P1, P2…
            </span>
          ) : (
            <span className="font-mono text-[11px] font-bold text-white">
              {routeWaypoints.length} {routeWaypoints.length > 1 ? "pts" : "pt"} • {routeDistNm} MN
            </span>
          )}

          <div className="ml-auto flex items-center gap-1">
            {routeWaypoints.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onUndoRouteWaypoint}
                  title="Retirer le dernier waypoint"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-ocean-900 text-slate-300 hover:text-white"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onClearRouteWaypoints}
                  title="Effacer toute la route"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-ocean-900 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onChangeToolMode("none")}
              aria-label="Valider la route"
              className="flex min-h-[28px] items-center gap-1 rounded-lg bg-purple-400 px-2 text-[11px] font-extrabold text-ocean-950"
            >
              <Check className="h-3.5 w-3.5" /> OK
            </button>
          </div>
        </div>
      )}
    </>
  );
};
