import React from "react";
import { Check, CloudRain, Navigation, Ruler, Snowflake, Trash2, Undo2, X } from "lucide-react";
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
  portraitTopClass = "top-[146px]",
}) => {
  const isDesktop = layout === "desktop";
  const isLandscape = layout === "landscape-mobile";
  const isPortrait = layout === "portrait-mobile";

  const refSpeed = boat ? Math.max(4, boat.speed || 10) : 10;
  const rulerMetrics = computeRulerMetrics(rulerPoints, refSpeed);
  const routeDistNm = boat ? computeRouteChainDistanceNm(boat.lat, boat.lon, routeWaypoints) : 0;

  const toggleTool = (target: MapToolMode) => {
    onChangeToolMode(toolMode === target ? "none" : target);
  };

  // Position of the compact tool buttons per viewport layout
  const toolbarPosClass = isDesktop
    ? "left-[368px] top-20 flex-row"
    : isLandscape
      ? "left-2 top-[54px] flex-row"
      : `left-2 ${portraitTopClass} flex-col`;

  // Position of the active tool info pill (Ruler / Route) per viewport layout
  const bannerPosClass = isDesktop
    ? "left-[368px] top-[130px]"
    : isLandscape
      ? "left-[176px] top-[54px] right-[58px]"
      : `left-[58px] right-[58px] ${portraitTopClass}`;

  return (
    <>
      {/* Map Tool Buttons */}
      <div
        className={`pointer-events-auto fixed z-20 flex items-center gap-1.5 rounded-2xl border border-slate-700/80 bg-ocean-950/88 p-1 shadow-xl backdrop-blur-md ${toolbarPosClass}`}
      >
        {/* Ruler Tool */}
        <button
          type="button"
          onClick={() => toggleTool("ruler")}
          title="Règle de distance, cap et temps estimé"
          aria-label="Outil règle de distance"
          className={`flex items-center justify-center gap-1.5 rounded-xl font-bold transition active:scale-95 ${
            isDesktop ? "min-h-[38px] px-2.5 text-xs" : "h-9 w-9"
          } ${
            toolMode === "ruler"
              ? "bg-sky-400 text-ocean-950 shadow"
              : "text-sky-300 hover:bg-ocean-900"
          }`}
        >
          <Ruler className="h-4 w-4 shrink-0" />
          {isDesktop && <span>Règle</span>}
        </button>

        {/* Multi-Waypoint Route Tool */}
        {canEditRoute && (
          <button
            type="button"
            onClick={() => toggleTool("route")}
            title="Tracer une route multi-waypoints sur la carte"
            aria-label="Route multi-waypoints"
            className={`relative flex items-center justify-center gap-1.5 rounded-xl font-bold transition active:scale-95 ${
              isDesktop ? "min-h-[38px] px-2.5 text-xs" : "h-9 w-9"
            } ${
              toolMode === "route"
                ? "bg-purple-400 text-ocean-950 shadow"
                : routeWaypoints.length > 0
                  ? "bg-purple-500/20 text-purple-200 ring-1 ring-purple-400/50"
                  : "text-purple-300 hover:bg-ocean-900"
            }`}
          >
            <Navigation className="h-4 w-4 shrink-0" />
            {isDesktop && (
              <span>
                Route{routeWaypoints.length > 0 ? ` (${routeWaypoints.length})` : ""}
              </span>
            )}
            {!isDesktop && routeWaypoints.length > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-purple-400 px-1 font-mono text-[9px] font-extrabold text-ocean-950">
                {routeWaypoints.length}
              </span>
            )}
          </button>
        )}

        {/* Weather Isobars (D / A) Toggle */}
        {showIsobarToggle && (
          <button
            type="button"
            onClick={onToggleIsobars}
            title="Afficher / masquer les isobares et dépressions (D / A)"
            aria-label="Isobares météo"
            className={`flex items-center justify-center gap-1.5 rounded-xl font-bold transition active:scale-95 ${
              isDesktop ? "min-h-[38px] px-2.5 text-xs" : "h-9 w-9"
            } ${
              showIsobars
                ? "bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/50"
                : "text-slate-400 hover:bg-ocean-900 hover:text-slate-200"
            }`}
          >
            <CloudRain className="h-4 w-4 shrink-0" />
            {isDesktop && <span>Isobares</span>}
          </button>
        )}

        {/* Ice Exclusion Zone (ZEA) Toggle — visible on Tour du Monde or when active */}
        {(isIceZoneRelevant || showIceZone) && (
          <button
            type="button"
            onClick={onToggleIceZone}
            title="Zone d'Exclusion Antarctique (ZEA — glaces)"
            aria-label="Zone d'exclusion des glaces"
            className={`flex items-center justify-center gap-1.5 rounded-xl font-bold transition active:scale-95 ${
              isDesktop ? "min-h-[38px] px-2.5 text-xs" : "h-9 w-9"
            } ${
              showIceZone
                ? "bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/60"
                : "text-slate-400 hover:bg-ocean-900 hover:text-rose-300"
            }`}
          >
            <Snowflake className="h-4 w-4 shrink-0" />
            {isDesktop && <span>ZEA Glaces</span>}
          </button>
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
