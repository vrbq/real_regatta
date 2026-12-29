import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import {
  Activity,
  BookOpen,
  Clock,
  Compass,
  Crosshair,
  ExternalLink,
  FastForward,
  Flag,
  Home,
  LogIn,
  LogOut,
  MoreVertical,
  Pause,
  Play,
  Square,
  Target,
  Trophy,
  Unlock,
  Wind,
  X,
} from "lucide-react";
import { CompassControl } from "./components/CompassControl";
import { GlossaryModal } from "./components/GlossaryModal";
import { HomeMenu } from "./components/HomeMenu";
import { LeaderboardPanel } from "./components/LeaderboardPanel";
import { MapToolsBar, type MapToolMode } from "./components/MapToolsBar";
import { MobileNavDock, type MobilePanel } from "./components/MobileNavDock";
import { NauticalMap } from "./components/NauticalMap";
import { OrdersPanel } from "./components/OrdersPanel";
import { PolarChart } from "./components/PolarChart";
import { TutorialHudBanner } from "./components/TutorialHudBanner";
import { VrSteeringWheel } from "./components/VrSteeringWheel";
import { WeatherTimeline } from "./components/WeatherTimeline";
import { WindParticleLayer } from "./components/WindParticleLayer";
import { formatHistoricalDate } from "./engine/historicalRaces";
import type { GeoPoint, RouteWaypoint } from "./engine/navigationTools";
import {
  bearingDeg,
  bestSailFor,
  computeProjection24h,
  computeSignedTwa,
  computeWindAt,
  moveGeodesic,
  normalizeAngle,
  polarSpeed,
  sailEfficiency,
} from "./engine/sailing";
import { computeTutorialWindAt, loadTutorialPlayerScores, TUTORIAL_RACE } from "./engine/tutorialMission";
import { useAdminCheat } from "./hooks/useAdminCheat";
import { useFirebaseAuth } from "./hooks/useFirebaseAuth";
import { useFirestoreRace } from "./hooks/useFirestoreRace";
import { useHistoricalRace } from "./hooks/useHistoricalRace";
import { useSoloRaces } from "./hooks/useSoloRaces";
import { useTutorialMission } from "./hooks/useTutorialMission";
import { useViewportLayout } from "./hooks/useViewportLayout";

type ViewMode = "menu" | "online" | "solo" | "historical" | "tutorial";
type PanelTab = "helm" | "polar" | "orders" | "fleet";

const NOVICE_TIP_KEY = "offshore2d_novice_tip_dismissed_v1";

function formatSoloClock(simTimeMs: number, simStartMs: number): string {
  const elapsedMin = Math.max(0, Math.floor((simTimeMs - simStartMs) / 60_000));
  const day = Math.floor(elapsedMin / 1440) + 1;
  const d = new Date(simTimeMs);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `J${day} • ${hh}h${mm}`;
}

export const App: React.FC = () => {
  const { user, loading, authError, needsBrowserFallback, signInWithGoogle, logout } =
    useFirebaseAuth();
  const admin = useAdminCheat();

  const layout = useViewportLayout();
  const isDesktop = layout === "desktop";
  const isLandscapeMobile = layout === "landscape-mobile";
  const isPortraitMobile = layout === "portrait-mobile";

  const online = useFirestoreRace(user, signInWithGoogle);

  const [viewMode, setViewMode] = useState<ViewMode>("menu");
  const [activeSoloSlug, setActiveSoloSlug] = useState<string | null>(null);
  const [activeHistoricalSlug, setActiveHistoricalSlug] = useState<string | null>(null);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [confirmStopInGame, setConfirmStopInGame] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("none");
  const [mobileWeatherOpen, setMobileWeatherOpen] = useState(false);
  const [previewHeading, setPreviewHeading] = useState<number | null>(null);
  const [noviceTipDismissed, setNoviceTipDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NOVICE_TIP_KEY) === "1";
    } catch {
      return false;
    }
  });

  const tutorial = useTutorialMission(viewMode === "tutorial");
  const solo = useSoloRaces(viewMode === "solo", activeSoloSlug);
  const historical = useHistoricalRace(viewMode === "historical", activeHistoricalSlug);

  const [mapInstance, setMapInstance] = useState<MapLibreMap | null>(null);
  const [weatherOffsetHours, setWeatherOffsetHours] = useState(0);
  const [windVisible, setWindVisible] = useState(true);
  const [showIsobars, setShowIsobars] = useState(false);
  const [showIceZone, setShowIceZone] = useState(false);
  const [mapToolMode, setMapToolMode] = useState<MapToolMode>("none");
  const [rulerPoints, setRulerPoints] = useState<GeoPoint[]>([]);
  const [onlineRouteWaypoints, setOnlineRouteWaypoints] = useState<RouteWaypoint[]>([]);
  const [activeTab, setActiveTab] = useState<PanelTab>("helm");
  const [pickingWaypoint, setPickingWaypoint] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lon: number } | null>(null);

  const bestTutorialMinutes = useMemo(() => {
    const scores = loadTutorialPlayerScores();
    return scores.length > 0 ? scores[0].minutes : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, tutorial.completed]);

  const displayRace =
    viewMode === "tutorial"
      ? TUTORIAL_RACE
      : viewMode === "historical"
        ? historical.activeEdition.race
        : viewMode === "solo"
          ? solo.activeRace
          : online.activeRace;

  // Auto-enable Antarctic Ice Exclusion Zone (ZEA) on Tour du Monde & Vendée Globe 2024
  useEffect(() => {
    setShowIceZone(displayRace.slug === "tour-du-monde" || displayRace.slug === "vendee-globe-2024");
    setMapToolMode("none");
    setRulerPoints([]);
  }, [displayRace.slug, viewMode]);

  const rawDisplayBoat =
    viewMode === "tutorial"
      ? tutorial.boat
      : viewMode === "historical"
        ? historical.myBoat
        : viewMode === "solo"
          ? solo.activeState?.boat ?? null
          : online.myBoat;

  // Apply live previewHeading immediately while dragging the wheel
  const displayBoat = useMemo(() => {
    if (!rawDisplayBoat || previewHeading === null) return rawDisplayBoat;
    return { ...rawDisplayBoat, heading: previewHeading };
  }, [rawDisplayBoat, previewHeading]);

  const rawDisplayFleet =
    viewMode === "tutorial"
      ? [tutorial.boat]
      : viewMode === "historical"
        ? historical.fleet
        : viewMode === "solo"
          ? solo.fleet
          : online.fleet;

  const displayFleet = useMemo(() => {
    if (!displayBoat || previewHeading === null) return rawDisplayFleet;
    return rawDisplayFleet.map((b) =>
      b.id === displayBoat.id ? { ...b, heading: previewHeading } : b
    );
  }, [rawDisplayFleet, displayBoat, previewHeading]);

  const displayTrack =
    viewMode === "tutorial"
      ? tutorial.track
      : viewMode === "historical"
        ? historical.activeState?.track ?? []
        : viewMode === "solo"
          ? solo.activeState?.track ?? []
          : online.myTrack;

  const activeRouteWaypoints: RouteWaypoint[] =
    viewMode === "tutorial"
      ? tutorial.routeWaypoints
      : viewMode === "historical"
        ? historical.routeWaypoints
        : viewMode === "solo"
          ? solo.routeWaypoints
          : viewMode === "online"
            ? onlineRouteWaypoints
            : [];

  const rawDisplayProjection = useMemo(() => {
    if (viewMode === "tutorial") return tutorial.projection;
    if (viewMode === "historical") return historical.projection;
    if (viewMode === "solo") return solo.projection;
    if (online.myBoat && onlineRouteWaypoints.length > 0) {
      return computeProjection24h(
        online.myBoat.lat,
        online.myBoat.lon,
        online.myBoat.mode,
        online.myBoat.target_value,
        online.activeRace.boat_class,
        online.myOrders,
        onlineRouteWaypoints
      );
    }
    return online.projection;
  }, [viewMode, tutorial.projection, solo.projection, online.myBoat, online.activeRace.boat_class, online.myOrders, online.projection, onlineRouteWaypoints]);

  // Real 12h polar-based preview while dragging the steering wheel (grows/shrinks live with wind & TWA!)
  const preview12h = useMemo(() => {
    if (!rawDisplayBoat || previewHeading === null) return null;
    const pts = [];
    let cLat = rawDisplayBoat.lat;
    let cLon = rawDisplayBoat.lon;
    let totalDistNm = 0;
    let initialSpeedKt = 0;

    pts.push({
      timestamp: new Date().toISOString(),
      offset_hours: 0,
      lat: cLat,
      lon: cLon,
      speed: rawDisplayBoat.speed,
      heading: previewHeading,
      grounded: false,
    });

    for (let s = 1; s <= 24; s++) {
      const offsetH = s * 0.5;
      const w =
        viewMode === "tutorial"
          ? computeTutorialWindAt(cLat, cLon)
          : computeWindAt(cLat, cLon, weatherOffsetHours + offsetH);
      const absTwa = Math.abs(computeSignedTwa(previewHeading, w.twd));
      const sail =
        rawDisplayBoat.sail_mode === "AUTO"
          ? bestSailFor(absTwa, w.tws)
          : rawDisplayBoat.current_sail;
      const bsp =
        polarSpeed(displayRace.boat_class, absTwa, w.tws) *
        sailEfficiency(sail, absTwa, w.tws);
      if (s === 1) initialSpeedKt = bsp;
      const stepDist = bsp * 0.5;
      totalDistNm += stepDist;
      const [nLat, nLon] = moveGeodesic(cLat, cLon, previewHeading, stepDist);
      cLat = nLat;
      cLon = nLon;
      pts.push({
        timestamp: new Date(Date.now() + offsetH * 3600_000).toISOString(),
        offset_hours: offsetH,
        lat: Number(cLat.toFixed(5)),
        lon: Number(cLon.toFixed(5)),
        speed: Number(bsp.toFixed(2)),
        heading: previewHeading,
        grounded: false,
      });
    }
    return {
      points: pts,
      stats: {
        speedKt: Number(initialSpeedKt.toFixed(1)),
        dist12hNm: Number(totalDistNm.toFixed(1)),
      },
    };
  }, [rawDisplayBoat, previewHeading, viewMode, displayRace.boat_class, weatherOffsetHours]);

  const displayProjection = preview12h ? preview12h.points : rawDisplayProjection;

  const displayPolar =
    viewMode === "tutorial"
      ? tutorial.polar
      : viewMode === "historical"
        ? historical.polar
        : viewMode === "solo"
          ? solo.polar
          : online.polar;

  const displayOrders = viewMode === "online" ? online.myOrders : [];

  const activeUpdateControl =
    viewMode === "tutorial"
      ? tutorial.updateControl
      : viewMode === "historical"
        ? historical.updateControl
        : viewMode === "solo"
          ? solo.updateControl
          : online.updateControl;

  const focusCoords = useCallback(
    (lat: number, lon: number, zoom?: number) => {
      if (!mapInstance) return;
      mapInstance.flyTo({
        center: [lon, lat],
        zoom: zoom ?? Math.max(mapInstance.getZoom(), 6.5),
        duration: 700,
      });
    },
    [mapInstance]
  );

  // Fly map cleanly whenever entering a mode or changing active race
  useEffect(() => {
    if (!mapInstance || viewMode === "menu") return;
    if (viewMode === "tutorial") {
      focusCoords(42.55, 7.0, 6.8);
      return;
    }
    const targetZoom = displayRace.slug === "sprint-manche-bretagne" ? 7 : 4.2;
    if (displayBoat) {
      focusCoords(displayBoat.lat, displayBoat.lon, targetZoom);
    } else {
      focusCoords(displayRace.start.lat, displayRace.start.lon, targetZoom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapInstance, viewMode, displayRace.slug]);

  const handleOpenOnlineRace = useCallback(
    async (raceId: number, joinIfNeeded: boolean) => {
      online.selectRace(raceId);
      setConfirmStopInGame(false);
      setMobileMenuOpen(false);
      setMobilePanel("none");
      setActiveTab("helm");
      setViewMode("online");
      if (joinIfNeeded) {
        await online.joinRace(raceId);
      }
    },
    [online]
  );

  const handleOpenSoloRace = useCallback(
    (slug: string) => {
      solo.startOrResumeSolo(slug);
      setActiveSoloSlug(slug);
      setConfirmStopInGame(false);
      setMobileMenuOpen(false);
      setMobilePanel("none");
      setActiveTab("helm");
      setViewMode("solo");
    },
    [solo]
  );

  const handleOpenHistoricalRace = useCallback(
    (slug: string) => {
      historical.startOrResumeHistorical(slug);
      setActiveHistoricalSlug(slug);
      setConfirmStopInGame(false);
      setMobileMenuOpen(false);
      setMobilePanel("none");
      setActiveTab("helm");
      setViewMode("historical");
    },
    [historical]
  );

  const handleStartTutorial = useCallback(() => {
    tutorial.resetMission();
    setConfirmStopInGame(false);
    setMobileMenuOpen(false);
    setMobilePanel("none");
    setActiveTab("helm");
    setViewMode("tutorial");
  }, [tutorial]);

  const handleStopCurrentRace = useCallback(async () => {
    setConfirmStopInGame(false);
    setMobileMenuOpen(false);
    setMobilePanel("none");
    if (viewMode === "tutorial") {
      setViewMode("menu");
      return;
    }
    if (viewMode === "historical" && activeHistoricalSlug) {
      historical.stopHistoricalRace(activeHistoricalSlug);
      setActiveHistoricalSlug(null);
      setViewMode("menu");
      return;
    }
    if (viewMode === "solo" && activeSoloSlug) {
      solo.stopSoloRace(activeSoloSlug);
      setActiveSoloSlug(null);
      setViewMode("menu");
      return;
    }
    if (viewMode === "online") {
      await online.abandonRace(online.activeRace.id);
      setViewMode("menu");
    }
  }, [viewMode, activeSoloSlug, activeHistoricalSlug, solo, historical, online]);

  const handleMapClick = useCallback(
    (lat: number, lon: number) => {
      if (pickingWaypoint) {
        setPickedCoords({ lat, lon });
        setPickingWaypoint(false);
        setActiveTab("orders");
        setMobilePanel("orders");
        return;
      }
      if (mapToolMode === "ruler") {
        setRulerPoints((prev) => (prev.length >= 12 ? prev : [...prev, { lat, lon }]));
        return;
      }
      if (mapToolMode === "route") {
        if (viewMode === "tutorial") {
          tutorial.addRouteWaypoint(lat, lon);
        } else if (viewMode === "historical") {
          historical.addRouteWaypoint(lat, lon);
        } else if (viewMode === "solo") {
          solo.addRouteWaypoint(lat, lon);
        } else if (viewMode === "online" && online.myBoat) {
          const wp: RouteWaypoint = {
            id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            lat: Number(lat.toFixed(5)),
            lon: Number(lon.toFixed(5)),
          };
          setOnlineRouteWaypoints((prev) => {
            if (prev.length >= 12) return prev;
            const next = [...prev, wp];
            if (next.length === 1 && online.myBoat) {
              const brg = Math.round(bearingDeg(online.myBoat.lat, online.myBoat.lon, wp.lat, wp.lon));
              void online.updateControl({ mode: "HDG", target_value: brg });
            } else if (next.length >= 2) {
              const prevWp = next[next.length - 2];
              const nextBrg = Math.round(bearingDeg(prevWp.lat, prevWp.lon, wp.lat, wp.lon));
              void online.createOrder({
                order_type: "WAYPOINT",
                waypoint_lat: prevWp.lat,
                waypoint_lon: prevWp.lon,
                mode: "HDG",
                target_value: nextBrg,
              });
            }
            return next;
          });
        }
      }
    },
    [pickingWaypoint, mapToolMode, viewMode, tutorial, historical, solo, online]
  );

  const nextCheckpoint = useMemo(() => {
    if (!displayBoat) return null;
    const idx = Math.min(displayBoat.next_checkpoint_idx, displayRace.checkpoints.length - 1);
    return displayRace.checkpoints[idx] ?? null;
  }, [displayBoat, displayRace.checkpoints]);

  const handleAimNextCheckpoint = useCallback(() => {
    if (!displayBoat || !nextCheckpoint) return;
    const directBrg = bearingDeg(displayBoat.lat, displayBoat.lon, nextCheckpoint.lat, nextCheckpoint.lon);
    const signedTwa = computeSignedTwa(directBrg, displayBoat.twd);
    let targetHdg = directBrg;
    // If direct bearing is inside the headwind No-Go Zone (< 36°), steer to the closest optimal upwind tack (42°)
    if (Math.abs(signedTwa) < 36) {
      const tackSign = signedTwa >= 0 ? 1 : -1;
      targetHdg = normalizeAngle(displayBoat.twd - tackSign * 42);
    }
    void activeUpdateControl({ mode: "HDG", target_value: Math.round(targetHdg) });
  }, [displayBoat, nextCheckpoint, activeUpdateControl]);

  const dismissNoviceTip = useCallback(() => {
    setNoviceTipDismissed(true);
    try {
      localStorage.setItem(NOVICE_TIP_KEY, "1");
    } catch {
      // ignore
    }
  }, []);

  if (loading) {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-ocean-950 text-cyan-400">
        <div className="flex items-center gap-3 text-sm font-medium">
          <Compass className="h-6 w-6 animate-spin" />
          Chargement d&apos;Offshore 2D...
        </div>
      </div>
    );
  }

  if (viewMode === "menu") {
    return (
      <>
        {admin.adminToast && (
          <div className="pointer-events-none fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full border border-amber-400/70 bg-ocean-950/95 px-4 py-1.5 text-xs font-bold text-amber-200 shadow-2xl backdrop-blur-md">
            {admin.adminToast}
          </div>
        )}
        <HomeMenu
          user={user}
          onlineRaces={online.races}
          soloMap={solo.soloMap}
          histMap={historical.histMap}
          bestTutorialMinutes={bestTutorialMinutes}
          onSignIn={() => void signInWithGoogle()}
          onLogout={() => void logout()}
          onOpenOnlineRace={(id, join) => void handleOpenOnlineRace(id, join)}
          onAbandonOnlineRace={online.abandonRace}
          onOpenSoloRace={handleOpenSoloRace}
          onStopSoloRace={solo.stopSoloRace}
          onOpenHistoricalRace={handleOpenHistoricalRace}
          onStopHistoricalRace={historical.stopHistoricalRace}
          onStartTutorial={handleStartTutorial}
          onOpenGlossary={() => setGlossaryOpen(true)}
          onSecretTap={admin.registerSecretTap}
        />
        <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
      </>
    );
  }

  const tabs: { id: PanelTab; label: string; icon: React.ReactNode }[] = [
    { id: "helm", label: "Barre", icon: <Compass className="h-4 w-4" /> },
    { id: "polar", label: "Polaire", icon: <Activity className="h-4 w-4" /> },
    { id: "orders", label: "Route", icon: <Clock className="h-4 w-4" /> },
    { id: "fleet", label: "Flotte", icon: <Trophy className="h-4 w-4" /> },
  ];

  const modeSubtitle =
    viewMode === "tutorial"
      ? `Tutoriel guidé${admin.isAdminCheat ? ` • ×${tutorial.speedMultiplier}` : ""}`
      : viewMode === "historical"
        ? `Vendée Globe 2024 • #${historical.myBoat?.rank ?? "-"}/${historical.fleet.length}${admin.isAdminCheat ? ` • ×${historical.activeState?.speedMultiplier ?? 1}` : ""}`
        : viewMode === "solo"
          ? `Course solo${admin.isAdminCheat ? ` • ×${solo.activeState?.speedMultiplier ?? 1}` : ""}`
          : `Course en ligne${online.myBoat?.rank ? ` • #${online.myBoat.rank}` : ""}`;

  const renderDesktopPanelContent = () => {
    if (activeTab === "fleet") {
      return (
        <LeaderboardPanel
          fleet={displayFleet}
          myBoatId={displayBoat?.id ?? null}
          totalCheckpoints={displayRace.checkpoints.length}
          onFocusBoat={(b) => focusCoords(b.lat, b.lon)}
        />
      );
    }

    if (!displayBoat) {
      return (
        <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
          <p className="text-xs text-slate-200">
            Prenez le départ de <strong>{online.activeRace.name}</strong> en temps réel avec bots et
            multijoueur.
          </p>
          <button
            type="button"
            onClick={() => void online.joinRace(online.activeRace.id)}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-xs font-bold text-ocean-950 hover:bg-emerald-400"
          >
            <Flag className="h-4 w-4" />
            {user ? "Prendre le départ" : "Se connecter avec Google & Partir"}
          </button>
          {authError && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/60 p-2 text-[11px] text-amber-200">
              {authError}
            </div>
          )}
          {needsBrowserFallback && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
            >
              <ExternalLink className="h-4 w-4" /> Ouvrir dans le navigateur pour se connecter
            </a>
          )}
        </div>
      );
    }

    if (activeTab === "helm") {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-xl bg-ocean-900/90 p-2">
              <div className="text-[10px] text-slate-400">Vitesse</div>
              <div className="font-mono text-sm font-bold text-cyan-300">
                {displayBoat.speed.toFixed(1)} nd
              </div>
            </div>
            <div className="rounded-xl bg-ocean-900/90 p-2">
              <div className="text-[10px] text-slate-400">Vent</div>
              <div className="font-mono text-xs font-bold text-white">
                {displayBoat.tws.toFixed(0)} nd / {Math.round(displayBoat.twd)}°
              </div>
            </div>
            <div className="rounded-xl bg-ocean-900/90 p-2">
              <div className="text-[10px] text-slate-400">Arrivée</div>
              <div className="font-mono text-sm font-bold text-emerald-300">
                {displayBoat.dtf_nm.toFixed(0)} MN
              </div>
            </div>
          </div>

          <CompassControl
            boat={displayBoat}
            boatClass={displayRace.boat_class}
            highlightTarget={viewMode === "tutorial" ? tutorial.highlightTarget : "none"}
            recommendedSail={viewMode === "tutorial" ? tutorial.recommendedSail : undefined}
            nextCheckpointName={nextCheckpoint?.name}
            onAimNextCheckpoint={nextCheckpoint ? handleAimNextCheckpoint : undefined}
            onPreviewHeading={setPreviewHeading}
            onUpdateControl={activeUpdateControl}
          />
        </div>
      );
    }

    if (activeTab === "polar") {
      return (
        <PolarChart
          polar={displayPolar}
          onSelectVmgTwa={(twa) => {
            void activeUpdateControl({ mode: "TWA", target_value: twa });
          }}
        />
      );
    }

    if (viewMode !== "online") {
      return (
        <div className="space-y-3 rounded-xl border border-slate-800 bg-ocean-900/60 p-3 text-xs text-slate-300">
          <div>
            <div className="font-bold text-purple-300">Route multi-waypoints sur carte</div>
            <p className="mt-1 text-[11px] text-slate-400">
              Tracez une chaîne de waypoints (W1, W2…) directement sur la carte : votre voilier les
              enchaînera automatiquement.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMapToolMode(mapToolMode === "route" ? "none" : "route")}
            className={`min-h-[42px] w-full rounded-xl text-xs font-bold transition ${
              mapToolMode === "route"
                ? "bg-purple-400 text-ocean-950"
                : "border border-purple-400/50 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25"
            }`}
          >
            {mapToolMode === "route"
              ? "Terminer le tracé sur carte"
              : "Tracer des waypoints sur la carte"}
          </button>
          {activeRouteWaypoints.length > 0 && (
            <div className="space-y-1">
              {activeRouteWaypoints.map((wp, i) => (
                <div
                  key={wp.id}
                  className="flex items-center justify-between rounded-lg bg-ocean-950 px-2.5 py-1.5 font-mono text-[11px]"
                >
                  <span className="font-bold text-purple-300">W{i + 1}</span>
                  <span className="text-slate-300">
                    {wp.lat.toFixed(2)}°, {wp.lon.toFixed(2)}°
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (viewMode === "tutorial") tutorial.removeRouteWaypoint(wp.id);
                      else if (viewMode === "historical") historical.removeRouteWaypoint(wp.id);
                      else solo.removeRouteWaypoint(wp.id);
                    }}
                    className="text-rose-400 hover:text-rose-300"
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (viewMode === "tutorial") tutorial.clearRouteWaypoints();
                  else if (viewMode === "historical") historical.clearRouteWaypoints();
                  else solo.clearRouteWaypoints();
                }}
                className="w-full rounded-lg border border-rose-500/35 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/15"
              >
                Effacer la route
              </button>
            </div>
          )}
        </div>
      );
    }

    return (
      <OrdersPanel
        orders={displayOrders}
        pickingWaypoint={pickingWaypoint}
        pickedCoords={pickedCoords}
        onStartPickWaypoint={() => setPickingWaypoint(true)}
        onCreateOrder={async (payload) => {
          await online.createOrder(payload);
          setPickingWaypoint(false);
          setPickedCoords(null);
        }}
        onDeleteOrder={online.deleteOrder}
      />
    );
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ocean-950 text-slate-100">
      {/* Fullscreen Map + Wind Particle Overlay */}
      <div className="absolute inset-0">
        <NauticalMap
          checkpoints={displayRace.checkpoints}
          nextCheckpointIdx={displayBoat?.next_checkpoint_idx ?? 0}
          fleet={displayFleet}
          myBoatId={displayBoat?.id ?? null}
          myTrack={displayTrack}
          projection={displayProjection}
          orders={displayOrders}
          rulerPoints={rulerPoints}
          routeWaypoints={activeRouteWaypoints}
          historicalTracksGeoJson={viewMode === "historical" ? historical.historicalTracksGeoJson : null}
          showIceZone={showIceZone}
          showIsobars={viewMode !== "tutorial" && showIsobars}
          weatherBounds={displayRace.bounds}
          weatherOffsetHours={weatherOffsetHours}
          pickingWaypoint={pickingWaypoint || mapToolMode !== "none"}
          onMapClick={handleMapClick}
          onMapReady={setMapInstance}
        />
        <WindParticleLayer
          map={mapInstance}
          offsetHours={weatherOffsetHours}
          visible={windVisible}
          historicalBaseTimestampMs={
            viewMode === "historical" && historical.activeState ? historical.activeState.simTimeMs : null
          }
          customGridProvider={viewMode === "tutorial" ? tutorial.gridProvider : undefined}
        />
      </div>

      {/* Live 12h Distance Preview Pill on Desktop when turning the Compass */}
      {isDesktop && preview12h && previewHeading !== null && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2 rounded-full border border-cyan-400/60 bg-ocean-950/95 px-3.5 py-1.5 font-mono text-xs font-extrabold text-white shadow-2xl backdrop-blur-md">
          Cap <span className="text-amber-300">{Math.round(previewHeading)}°</span> •{" "}
          <span className={preview12h.stats.speedKt < 3 ? "text-rose-400" : "text-cyan-300"}>
            {preview12h.stats.speedKt.toFixed(1)} nd
          </span>{" "}
          • <span className="text-emerald-300">{preview12h.stats.dist12hNm.toFixed(1)} MN / 12h</span>
        </div>
      )}

      {/* Map Navigation Tools (Ruler, Multi-Waypoint Route, Isobars D/A, ZEA Ice Zone) */}
      <MapToolsBar
        layout={layout}
        toolMode={mapToolMode}
        onChangeToolMode={(m) => {
          setMapToolMode(m);
          if (m !== "none") setMobilePanel("none");
        }}
        boat={displayBoat}
        rulerPoints={rulerPoints}
        onStartRulerFromBoat={() => {
          if (displayBoat) setRulerPoints([{ lat: displayBoat.lat, lon: displayBoat.lon }]);
        }}
        onUndoRulerPoint={() => setRulerPoints((prev) => prev.slice(0, -1))}
        onClearRuler={() => setRulerPoints([])}
        routeWaypoints={activeRouteWaypoints}
        canEditRoute={
          viewMode === "tutorial" ||
          viewMode === "solo" ||
          viewMode === "historical" ||
          (viewMode === "online" && !!online.myBoat)
        }
        onUndoRouteWaypoint={() => {
          if (viewMode === "tutorial") tutorial.removeLastRouteWaypoint();
          else if (viewMode === "historical") historical.removeLastRouteWaypoint();
          else if (viewMode === "solo") solo.removeLastRouteWaypoint();
          else setOnlineRouteWaypoints((prev) => prev.slice(0, -1));
        }}
        onClearRouteWaypoints={() => {
          if (viewMode === "tutorial") tutorial.clearRouteWaypoints();
          else if (viewMode === "historical") historical.clearRouteWaypoints();
          else if (viewMode === "solo") solo.clearRouteWaypoints();
          else setOnlineRouteWaypoints([]);
        }}
        showIsobars={showIsobars}
        onToggleIsobars={() => setShowIsobars((v) => !v)}
        showIsobarToggle={viewMode !== "tutorial"}
        showIceZone={showIceZone}
        onToggleIceZone={() => setShowIceZone((v) => !v)}
        isIceZoneRelevant={displayRace.slug === "tour-du-monde" || displayRace.slug === "vendee-globe-2024"}
        portraitTopClass={
          viewMode === "tutorial"
            ? "top-[116px]"
            : viewMode === "solo" || viewMode === "historical"
              ? "top-[98px]"
              : "top-[58px]"
        }
      />

      {/* Admin mode feedback toast */}
      {admin.adminToast && (
        <div className="pointer-events-none fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full border border-amber-400/70 bg-ocean-950/95 px-4 py-1.5 text-xs font-bold text-amber-200 shadow-2xl backdrop-blur-md">
          {admin.adminToast}
        </div>
      )}

      {/* Single Weather Forecast Control (Desktop: bottom bar; Mobile: compact toggle pill so map stays open!) */}
      {isDesktop ? (
        <div className="pointer-events-none fixed bottom-4 left-[368px] z-20 w-[420px] max-w-[calc(100vw-460px)]">
          <WeatherTimeline
            offsetHours={weatherOffsetHours}
            onChange={setWeatherOffsetHours}
            windVisible={windVisible}
            onToggleWind={() => setWindVisible((v) => !v)}
          />
        </div>
      ) : (
        <>
          {/* Compact mobile weather pill (top-right under header) */}
          <button
            type="button"
            onClick={() => setMobileWeatherOpen((v) => !v)}
            className={`pointer-events-auto fixed right-2 z-20 flex min-h-[38px] items-center gap-1.5 rounded-2xl border px-2.5 py-1.5 text-[11px] font-bold shadow-xl backdrop-blur-md transition active:scale-95 ${
              isLandscapeMobile
                ? "top-[54px]"
                : viewMode === "tutorial"
                  ? "top-[116px]"
                  : viewMode === "solo" || viewMode === "historical"
                    ? "top-[98px]"
                    : "top-[58px]"
            } ${
              mobileWeatherOpen || weatherOffsetHours > 0
                ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                : "border-slate-700/80 bg-ocean-950/88 text-slate-200"
            }`}
          >
            <Wind className="h-3.5 w-3.5 text-cyan-300" />
            <span>{weatherOffsetHours > 0 ? `Vent +${weatherOffsetHours}h` : "Météo"}</span>
          </button>

          {mobileWeatherOpen && (
            <div
              className={`pointer-events-none fixed z-30 ${
                isLandscapeMobile
                  ? "bottom-2 left-[310px] right-2"
                  : viewMode === "tutorial"
                    ? "left-2 right-2 top-[160px]"
                    : viewMode === "solo" || viewMode === "historical"
                      ? "left-2 right-2 top-[142px]"
                      : "left-2 right-2 top-[102px]"
              }`}
            >
              <WeatherTimeline
                offsetHours={weatherOffsetHours}
                onChange={setWeatherOffsetHours}
                windVisible={windVisible}
                onToggleWind={() => setWindVisible((v) => !v)}
                compact
              />
            </div>
          )}
        </>
      )}

      {/* Friendly Novice Headwind / Stall Helper (actionable 1-tap fix!) */}
      {viewMode !== "tutorial" &&
        displayBoat &&
        !displayBoat.finish_time &&
        displayBoat.speed < 2.0 &&
        Math.abs(displayBoat.twa) < 35 &&
        nextCheckpoint && (
          <div
            className={`pointer-events-auto fixed left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-rose-400/60 bg-ocean-950/94 px-3 py-1.5 text-[11px] font-semibold text-rose-100 shadow-2xl backdrop-blur-md ${
              isDesktop ? "top-20" : "bottom-[238px]"
            }`}
          >
            <span>⚠️ Vent de face</span>
            <button
              type="button"
              onClick={handleAimNextCheckpoint}
              className="flex items-center gap-1 rounded-full bg-emerald-400 px-2.5 py-0.5 text-[10px] font-extrabold text-ocean-950 hover:bg-emerald-300"
            >
              <Target className="h-3 w-3" /> Reprendre le vent
            </button>
          </div>
        )}

      {/* One-time Novice Quick-Start Card (non-tutorial races, dismissed forever on click) */}
      {viewMode !== "tutorial" && displayBoat && !noviceTipDismissed && (
        <div
          className={`pointer-events-auto fixed z-30 rounded-2xl border border-cyan-400/50 bg-ocean-950/95 p-3.5 text-xs text-slate-200 shadow-2xl backdrop-blur-md ${
            isDesktop
              ? "bottom-20 right-4 w-80"
              : "left-3 right-3 top-[108px]"
          }`}
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="font-bold text-cyan-300">🧭 Comment piloter en 3 gestes</span>
            <button
              type="button"
              onClick={dismissNoviceTip}
              aria-label="Fermer l'aide"
              className="rounded-lg p-1 text-slate-400 hover:bg-ocean-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="space-y-1 text-[11px] text-slate-300">
            <li>
              1. <strong className="text-white">Tournez la barre</strong> (ou cliquez{" "}
              <strong className="text-emerald-300">Viser la porte</strong>) pour diriger votre voilier.
            </li>
            <li>
              2. Le <strong className="text-amber-300">trait orange</strong> montre où vous irez dans 12h.
            </li>
            <li>
              3. Les voiles passent en <strong className="text-cyan-300">automatique</strong> : passez les portes numérotées !
            </li>
          </ul>
          <button
            type="button"
            onClick={dismissNoviceTip}
            className="mt-2.5 min-h-[34px] w-full rounded-xl bg-cyan-500 text-xs font-bold text-ocean-950 hover:bg-cyan-400"
          >
            C&apos;est compris !
          </button>
        </div>
      )}

      {/* Tutorial Guided HUD */}
      {viewMode === "tutorial" && (
        <TutorialHudBanner
          stepIndex={tutorial.stepIndex}
          completed={tutorial.completed}
          windZone={tutorial.windZone}
          simTimeMs={tutorial.simTimeMs}
          elapsedMinutes={tutorial.elapsedMinutes}
          scoreboard={tutorial.scoreboard}
          paused={tutorial.paused}
          awaitingAction={tutorial.awaitingAction}
          resumeToast={tutorial.resumeToast}
          speedMultiplier={tutorial.speedMultiplier}
          isAdminCheat={admin.isAdminCheat}
          onTogglePause={tutorial.togglePause}
          onConfirmResume={tutorial.confirmStepAndResume}
          onChangeSpeed={tutorial.setSpeedMultiplier}
          onFastForward30m={tutorial.fastForward30m}
          onSkipStep={tutorial.skipStep}
          onRestart={tutorial.resetMission}
          onExit={() => setViewMode("menu")}
        />
      )}

      {/* Historical Mode (Vendée Globe 2024-2025) Date Pill (+ hidden Admin speed/skip controls) */}
      {viewMode === "historical" && historical.activeState && (
        <div
          className={`pointer-events-auto absolute z-20 flex flex-nowrap items-center justify-between gap-1.5 rounded-2xl border border-purple-400/50 bg-ocean-950/92 px-2.5 py-1 shadow-2xl backdrop-blur-md ${
            isDesktop
              ? "right-4 top-20"
              : isLandscapeMobile
                ? "left-1/2 top-2 -translate-x-1/2"
                : "left-2 right-2 top-[56px]"
          }`}
        >
          <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] font-bold text-purple-200">
            {formatHistoricalDate(historical.activeState.simTimeMs, historical.activeState.simStartMs)}
            {historical.myBoat?.rank ? ` • #${historical.myBoat.rank}/${historical.fleet.length}` : ""}
            {historical.windSource === "era5-real" && (
              <span
                className="rounded bg-emerald-500/20 px-1 py-0.5 text-[8px] font-bold text-emerald-300"
                title="Vents réels historiques de 2024"
              >
                Vents 2024
              </span>
            )}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={historical.togglePause}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-ocean-900 text-slate-200"
              title={historical.activeState.paused ? "Reprendre" : "Pause"}
            >
              {historical.activeState.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            </button>
            {admin.isAdminCheat && (
              <>
                {[1, 60, 360, 1440].map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => historical.setSpeedMultiplier(mult)}
                    className={`h-7 rounded-lg px-1.5 font-mono text-[10px] font-bold ${
                      !historical.activeState?.paused && historical.activeState?.speedMultiplier === mult
                        ? "bg-amber-400 text-ocean-950"
                        : "border border-amber-500/40 bg-ocean-900 text-amber-200"
                    }`}
                  >
                    ×{mult}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => historical.fastForwardHours(6)}
                  className="flex h-7 items-center gap-0.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-1.5 font-mono text-[10px] font-bold text-amber-200"
                  title="Admin : Avancer de 6 heures simulées"
                >
                  <FastForward className="h-3 w-3" /> +6h
                </button>
                <button
                  type="button"
                  onClick={admin.disableAdminCheat}
                  title="Quitter le mode Admin"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/20 text-rose-300"
                >
                  <Unlock className="h-3 w-3" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Solo Mode Clock Pill (+ hidden Admin speed/skip controls) */}
      {viewMode === "solo" && solo.activeState && (
        <div
          className={`pointer-events-auto absolute z-20 flex flex-nowrap items-center justify-between gap-1.5 rounded-2xl border border-sky-400/40 bg-ocean-950/90 px-2.5 py-1 shadow-2xl backdrop-blur-md ${
            isDesktop
              ? "right-4 top-20"
              : isLandscapeMobile
                ? "left-1/2 top-2 -translate-x-1/2"
                : "left-2 right-2 top-[56px]"
          }`}
        >
          <span className="shrink-0 font-mono text-[10px] font-bold text-sky-300">
            {formatSoloClock(solo.activeState.simTimeMs, solo.activeState.simStartMs)}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={solo.togglePause}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-ocean-900 text-slate-200"
              title={solo.activeState.paused ? "Reprendre" : "Pause"}
            >
              {solo.activeState.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            </button>
            {admin.isAdminCheat && (
              <>
                {[1, 10, 60, 180].map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => solo.setSpeedMultiplier(mult)}
                    className={`h-7 rounded-lg px-1.5 font-mono text-[10px] font-bold ${
                      !solo.activeState?.paused && solo.activeState?.speedMultiplier === mult
                        ? "bg-amber-400 text-ocean-950"
                        : "border border-amber-500/40 bg-ocean-900 text-amber-200"
                    }`}
                  >
                    ×{mult}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={solo.fastForward30m}
                  className="flex h-7 items-center gap-0.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-1.5 font-mono text-[10px] font-bold text-amber-200"
                >
                  <FastForward className="h-3 w-3" /> +30m
                </button>
                <button
                  type="button"
                  onClick={admin.disableAdminCheat}
                  title="Quitter le mode Admin"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/20 text-rose-300"
                >
                  <Unlock className="h-3 w-3" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Picking waypoint floating banner */}
      {pickingWaypoint && (
        <div className="pointer-events-auto absolute left-1/2 top-24 z-40 -translate-x-1/2 rounded-full border border-amber-400 bg-ocean-950/95 px-4 py-2 text-xs font-bold text-amber-300 shadow-2xl">
          Touchez un point sur la carte pour placer le point de passage
        </div>
      )}

      {/* ===================================================================== */}
      {/* COMPACT MOBILE HUD (BOTH PORTRAIT & LANDSCAPE!)                       */}
      {/* ===================================================================== */}
      {!isDesktop && (
        <>
          {/* Top Bar */}
          <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-1.5 p-2">
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode("menu")}
                aria-label="Menu principal"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/35 bg-ocean-950/90 text-cyan-300 shadow-lg backdrop-blur-md"
              >
                <Home className="h-4 w-4" />
              </button>

              {isLandscapeMobile && (
                <div
                  onClick={admin.registerSecretTap}
                  className="cursor-pointer select-none rounded-xl border border-slate-800 bg-ocean-950/88 px-2.5 py-1 shadow-lg backdrop-blur-md"
                >
                  <div className="max-w-[160px] truncate text-xs font-bold text-white">
                    {displayRace.name}
                  </div>
                  <div className="font-mono text-[10px] text-emerald-300">
                    {displayBoat ? `Arrivée ${Math.round(displayBoat.dtf_nm)} MN` : modeSubtitle}
                  </div>
                </div>
              )}
            </div>

            {/* Portrait Top Telemetry Strip */}
            {isPortraitMobile && (
              <div
                onClick={admin.registerSecretTap}
                className="pointer-events-auto flex min-w-0 flex-1 cursor-pointer select-none items-center justify-around gap-1 rounded-xl border border-slate-800 bg-ocean-950/90 px-2 py-1 font-mono shadow-lg backdrop-blur-md"
              >
                <div className="text-center">
                  <div className="text-[9px] uppercase text-slate-400">Vitesse</div>
                  <div className="text-xs font-extrabold text-cyan-300">
                    {displayBoat ? `${displayBoat.speed.toFixed(1)}` : "--"}
                    <span className="text-[9px] font-normal"> nd</span>
                  </div>
                </div>
                <div className="h-5 w-px bg-slate-800" />
                <div className="text-center">
                  <div className="text-[9px] uppercase text-slate-400">Vent</div>
                  <div className="text-xs font-bold text-sky-300">
                    {displayBoat ? `${Math.round(displayBoat.tws)} nd/${Math.round(displayBoat.twd)}°` : "--"}
                  </div>
                </div>
                <div className="h-5 w-px bg-slate-800" />
                <div className="text-center">
                  <div className="text-[9px] uppercase text-slate-400">Arrivée</div>
                  <div className="text-xs font-bold text-emerald-300">
                    {displayBoat ? `${Math.round(displayBoat.dtf_nm)} MN` : "--"}
                  </div>
                </div>
              </div>
            )}

            {/* Right controls: Landscape quick pills + Overflow menu */}
            <div className="pointer-events-auto relative flex shrink-0 items-center gap-1.5">
              {isLandscapeMobile && (
                <>
                  <button
                    type="button"
                    onClick={() => setMobilePanel(mobilePanel === "polar" ? "none" : "polar")}
                    title="Polaire"
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border shadow-lg backdrop-blur-md ${
                      mobilePanel === "polar"
                        ? "border-cyan-400 bg-cyan-500 text-ocean-950"
                        : "border-slate-700/80 bg-ocean-950/90 text-cyan-300"
                    }`}
                  >
                    <Activity className="h-4 w-4" />
                  </button>
                  {viewMode === "online" && (
                    <button
                      type="button"
                      onClick={() => setMobilePanel(mobilePanel === "orders" ? "none" : "orders")}
                      title="Ordres programmés"
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border shadow-lg backdrop-blur-md ${
                        mobilePanel === "orders"
                          ? "border-cyan-400 bg-cyan-500 text-ocean-950"
                          : "border-slate-700/80 bg-ocean-950/90 text-cyan-300"
                      }`}
                    >
                      <Clock className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMobilePanel(mobilePanel === "fleet" ? "none" : "fleet")}
                    title="Classement / Flotte"
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border shadow-lg backdrop-blur-md ${
                      mobilePanel === "fleet"
                        ? "border-cyan-400 bg-cyan-500 text-ocean-950"
                        : "border-slate-700/80 bg-ocean-950/90 text-amber-300"
                    }`}
                  >
                    <Trophy className="h-4 w-4" />
                  </button>
                </>
              )}

              {displayBoat && (
                <button
                  type="button"
                  onClick={() => focusCoords(displayBoat.lat, displayBoat.lon)}
                  aria-label="Centrer sur mon bateau"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-ocean-950/90 text-cyan-300 shadow-lg backdrop-blur-md"
                >
                  <Crosshair className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Options de course"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-ocean-950/90 text-slate-200 shadow-lg backdrop-blur-md"
              >
                <MoreVertical className="h-4 w-4" />
              </button>

              {mobileMenuOpen && (
                <div className="absolute right-0 top-12 w-52 space-y-1 rounded-2xl border border-cyan-500/30 bg-ocean-950/98 p-2 shadow-2xl backdrop-blur-md">
                  <div className="border-b border-slate-800 px-2 py-1.5">
                    <div className="truncate text-xs font-bold text-white">{displayRace.name}</div>
                    <div className="truncate text-[10px] text-cyan-300">{modeSubtitle}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setGlossaryOpen(true);
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-2.5 text-xs font-semibold text-slate-200 hover:bg-ocean-900"
                  >
                    <BookOpen className="h-4 w-4 text-cyan-400" /> Glossaire nautique
                  </button>
                  {displayBoat && (
                    <button
                      type="button"
                      onClick={() => void handleStopCurrentRace()}
                      className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/15"
                    >
                      <Square className="h-4 w-4" /> Arrêter cette course
                    </button>
                  )}
                  {user ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void logout();
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2 rounded-xl px-2.5 text-xs font-semibold text-slate-300 hover:bg-ocean-900"
                    >
                      <LogOut className="h-4 w-4" /> Déconnexion
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void signInWithGoogle();
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2 rounded-xl bg-cyan-500/20 px-2.5 text-xs font-bold text-cyan-200"
                    >
                      <LogIn className="h-4 w-4" /> Connexion Google
                    </button>
                  )}
                </div>
              )}
            </div>
          </header>

          {/* VR CIRCULAR STEERING WHEEL (Bottom-Left in BOTH Portrait & Landscape when no sheet hides it!) */}
          {displayBoat && mobilePanel === "none" && (
            <div
              className={`pointer-events-none fixed left-2 z-20 ${
                isLandscapeMobile ? "bottom-2" : "bottom-[72px]"
              }`}
            >
              <VrSteeringWheel
                boat={displayBoat}
                boatClass={displayRace.boat_class}
                compact={isLandscapeMobile}
                previewStats={preview12h?.stats ?? null}
                highlightTarget={viewMode === "tutorial" ? tutorial.highlightTarget : "none"}
                onAimNextCheckpoint={nextCheckpoint ? handleAimNextCheckpoint : undefined}
                onPreviewHeading={setPreviewHeading}
                onUpdateControl={activeUpdateControl}
                onOpenSails={() => setMobilePanel("sails")}
                onOpenTwaSheet={() => setMobilePanel("steer")}
              />
            </div>
          )}

          {/* Mobile Navigation Dock (Bottom bar in Portrait, floating sheets only in Landscape) */}
          <MobileNavDock
            boat={displayBoat}
            boatClass={displayRace.boat_class}
            fleet={displayFleet}
            totalCheckpoints={displayRace.checkpoints.length}
            polar={displayPolar}
            orders={displayOrders}
            routeWaypoints={activeRouteWaypoints}
            highlightTarget={viewMode === "tutorial" ? tutorial.highlightTarget : "none"}
            recommendedSail={viewMode === "tutorial" ? tutorial.recommendedSail : undefined}
            isOnlineMode={viewMode === "online"}
            pickingWaypoint={pickingWaypoint}
            pickedCoords={pickedCoords}
            activePanel={mobilePanel}
            onChangePanel={setMobilePanel}
            onUpdateControl={activeUpdateControl}
            onStartPickWaypoint={() => setPickingWaypoint(true)}
            onStartRouteEdit={
              viewMode === "tutorial" ||
              viewMode === "solo" ||
              viewMode === "historical" ||
              (viewMode === "online" && !!online.myBoat)
                ? () => setMapToolMode("route")
                : undefined
            }
            onClearRouteWaypoints={() => {
              if (viewMode === "tutorial") tutorial.clearRouteWaypoints();
              else if (viewMode === "historical") historical.clearRouteWaypoints();
              else if (viewMode === "solo") solo.clearRouteWaypoints();
              else setOnlineRouteWaypoints([]);
            }}
            onCreateOrder={async (payload) => {
              await online.createOrder(payload);
              setPickingWaypoint(false);
              setPickedCoords(null);
            }}
            onDeleteOrder={online.deleteOrder}
            onFocusBoat={(b) => focusCoords(b.lat, b.lon)}
            onJoinOnline={
              viewMode === "online" ? () => void online.joinRace(online.activeRace.id) : undefined
            }
            hideBottomBar={isLandscapeMobile}
          />
        </>
      )}

      {/* ===================================================================== */}
      {/* DESKTOP HUD (>= 1024px wide & >= 560px tall)                          */}
      {/* ===================================================================== */}
      {isDesktop && (
        <>
          <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-4">
            <div className="pointer-events-auto flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode("menu")}
                title="Retour au menu principal"
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-cyan-500/35 bg-ocean-950/90 px-3 text-xs font-bold text-cyan-300 shadow-xl backdrop-blur-md transition hover:border-cyan-400 hover:bg-cyan-500/15"
              >
                <Home className="h-4 w-4" />
                <span>Menu</span>
              </button>

              <div
                onClick={admin.registerSecretTap}
                className="min-w-0 cursor-pointer select-none rounded-2xl border border-slate-800 bg-ocean-950/88 px-3 py-1.5 shadow-xl backdrop-blur-md"
              >
                <div className="truncate text-sm font-bold leading-tight text-white">
                  {displayRace.name}
                </div>
                <div className="truncate text-[10px] text-cyan-300">{modeSubtitle}</div>
              </div>
            </div>

            {displayBoat && (
              <div className="pointer-events-auto hidden items-center gap-4 rounded-2xl border border-slate-800 bg-ocean-950/88 px-4 py-2 font-mono text-xs shadow-xl backdrop-blur-md xl:flex">
                <span>
                  <span className="text-slate-400">CAP </span>
                  <strong className="text-white">{Math.round(displayBoat.heading)}°</strong>
                </span>
                <span>
                  <span className="text-slate-400">ANGLE </span>
                  <strong className="text-amber-300">{Math.round(displayBoat.twa)}°</strong>
                </span>
                <span>
                  <span className="text-slate-400">VIT </span>
                  <strong className="text-cyan-300">{displayBoat.speed.toFixed(1)} nd</strong>
                </span>
                <span>
                  <span className="text-slate-400">VENT </span>
                  <strong className="text-sky-300">{displayBoat.tws.toFixed(1)} nd</strong>
                </span>
                <span>
                  <span className="text-slate-400">REST. </span>
                  <strong className="text-emerald-300">{displayBoat.dtf_nm.toFixed(1)} MN</strong>
                </span>
              </div>
            )}

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGlossaryOpen(true)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-ocean-950/88 px-2.5 text-xs font-semibold text-cyan-300 shadow-lg backdrop-blur-md hover:border-cyan-400"
              >
                <BookOpen className="h-4 w-4" />
                <span>Glossaire</span>
              </button>

              {displayBoat && (
                <button
                  type="button"
                  onClick={() => focusCoords(displayBoat.lat, displayBoat.lon)}
                  title="Centrer sur mon bateau"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700/80 bg-ocean-950/88 text-cyan-300 shadow-lg backdrop-blur-md hover:border-cyan-400"
                >
                  <Crosshair className="h-4 w-4" />
                </button>
              )}

              {displayBoat &&
                (confirmStopInGame ? (
                  <div className="flex items-center gap-1 rounded-xl border border-rose-500/60 bg-ocean-950/95 p-1 shadow-xl">
                    <button
                      type="button"
                      onClick={() => void handleStopCurrentRace()}
                      className="min-h-[36px] rounded-lg bg-rose-500 px-2.5 text-[11px] font-bold text-white hover:bg-rose-400"
                    >
                      Arrêter !
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmStopInGame(false)}
                      className="min-h-[36px] rounded-lg px-2 text-[11px] text-slate-300 hover:text-white"
                    >
                      Non
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmStopInGame(true)}
                    className="flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-ocean-950/88 px-2.5 text-xs font-semibold text-rose-300 shadow-lg backdrop-blur-md hover:bg-rose-500/20"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>Arrêter</span>
                  </button>
                ))}

              {user ? (
                <button
                  type="button"
                  onClick={() => void logout()}
                  title="Déconnexion"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700/80 bg-ocean-950/88 text-slate-300 shadow-lg backdrop-blur-md hover:border-rose-400/50 hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-3 text-xs font-bold text-ocean-950 shadow-lg hover:bg-cyan-400"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Google</span>
                </button>
              )}
            </div>
          </header>

          <aside className="pointer-events-auto absolute bottom-4 left-4 top-20 z-20 flex w-[336px] flex-col overflow-hidden rounded-2xl border border-cyan-500/20 bg-ocean-950/90 shadow-2xl backdrop-blur-md">
            <div className="grid grid-cols-4 border-b border-slate-800 bg-ocean-900/60 p-1">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition ${
                    activeTab === t.id
                      ? "bg-cyan-500/20 text-cyan-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3.5">{renderDesktopPanelContent()}</div>
          </aside>
        </>
      )}

      <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  );
};

export default App;
