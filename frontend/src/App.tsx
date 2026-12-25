import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import {
  Activity,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Crosshair,
  ExternalLink,
  FastForward,
  Flag,
  Home,
  LogIn,
  LogOut,
  Pause,
  Play,
  Square,
  Trophy,
} from "lucide-react";
import { CompassControl } from "./components/CompassControl";
import { GlossaryModal } from "./components/GlossaryModal";
import { HomeMenu } from "./components/HomeMenu";
import { LeaderboardPanel } from "./components/LeaderboardPanel";
import { NauticalMap } from "./components/NauticalMap";
import { OrdersPanel } from "./components/OrdersPanel";
import { PolarChart } from "./components/PolarChart";
import { TutorialHudBanner } from "./components/TutorialHudBanner";
import { WeatherTimeline } from "./components/WeatherTimeline";
import { WindParticleLayer } from "./components/WindParticleLayer";
import { loadTutorialPlayerScores, TUTORIAL_RACE } from "./engine/tutorialMission";
import { useFirebaseAuth } from "./hooks/useFirebaseAuth";
import { useFirestoreRace } from "./hooks/useFirestoreRace";
import { useSoloRaces } from "./hooks/useSoloRaces";
import { useTutorialMission } from "./hooks/useTutorialMission";

type ViewMode = "menu" | "online" | "solo" | "tutorial";
type PanelTab = "helm" | "polar" | "orders" | "fleet";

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

  const online = useFirestoreRace(user, signInWithGoogle);

  const [viewMode, setViewMode] = useState<ViewMode>("menu");
  const [activeSoloSlug, setActiveSoloSlug] = useState<string | null>(null);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [confirmStopInGame, setConfirmStopInGame] = useState(false);

  const tutorial = useTutorialMission(viewMode === "tutorial");
  const solo = useSoloRaces(viewMode === "solo", activeSoloSlug);

  const [mapInstance, setMapInstance] = useState<MapLibreMap | null>(null);
  const [weatherOffsetHours, setWeatherOffsetHours] = useState(0);
  const [windVisible, setWindVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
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
      : viewMode === "solo"
        ? solo.activeRace
        : online.activeRace;

  const displayBoat =
    viewMode === "tutorial"
      ? tutorial.boat
      : viewMode === "solo"
        ? solo.activeState?.boat ?? null
        : online.myBoat;

  const displayFleet =
    viewMode === "tutorial"
      ? [tutorial.boat]
      : viewMode === "solo"
        ? solo.fleet
        : online.fleet;

  const displayTrack =
    viewMode === "tutorial"
      ? tutorial.track
      : viewMode === "solo"
        ? solo.activeState?.track ?? []
        : online.myTrack;

  const displayProjection =
    viewMode === "tutorial"
      ? tutorial.projection
      : viewMode === "solo"
        ? solo.projection
        : online.projection;

  const displayPolar =
    viewMode === "tutorial"
      ? tutorial.polar
      : viewMode === "solo"
        ? solo.polar
        : online.polar;

  const displayOrders = viewMode === "online" ? online.myOrders : [];

  const activeUpdateControl =
    viewMode === "tutorial"
      ? tutorial.updateControl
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
    const targetZoom = displayRace.slug === "sprint-manche-bretagne" ? 7 : 4.5;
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
      setActiveTab("helm");
      setViewMode("solo");
    },
    [solo]
  );

  const handleStartTutorial = useCallback(() => {
    tutorial.resetMission();
    setConfirmStopInGame(false);
    setActiveTab("helm");
    setViewMode("tutorial");
  }, [tutorial]);

  const handleStopCurrentRace = useCallback(async () => {
    setConfirmStopInGame(false);
    if (viewMode === "tutorial") {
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
  }, [viewMode, activeSoloSlug, solo, online]);

  const handleMapClick = useCallback((lat: number, lon: number) => {
    setPickedCoords({ lat, lon });
    setPickingWaypoint(false);
    setDrawerOpen(true);
    setActiveTab("orders");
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
        <HomeMenu
          user={user}
          onlineRaces={online.races}
          soloMap={solo.soloMap}
          bestTutorialMinutes={bestTutorialMinutes}
          onSignIn={() => void signInWithGoogle()}
          onLogout={() => void logout()}
          onOpenOnlineRace={(id, join) => void handleOpenOnlineRace(id, join)}
          onAbandonOnlineRace={online.abandonRace}
          onOpenSoloRace={handleOpenSoloRace}
          onStopSoloRace={solo.stopSoloRace}
          onStartTutorial={handleStartTutorial}
          onOpenGlossary={() => setGlossaryOpen(true)}
        />
        <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
      </>
    );
  }

  const tabs: { id: PanelTab; label: string; icon: React.ReactNode }[] = [
    { id: "helm", label: "Barre", icon: <Compass className="h-4 w-4" /> },
    { id: "polar", label: "Polaire", icon: <Activity className="h-4 w-4" /> },
    { id: "orders", label: "Ordres", icon: <Clock className="h-4 w-4" /> },
    { id: "fleet", label: "Flotte", icon: <Trophy className="h-4 w-4" /> },
  ];

  const modeSubtitle =
    viewMode === "tutorial"
      ? `Tuto • ×${tutorial.speedMultiplier}`
      : viewMode === "solo"
        ? `Solo • ×${solo.activeState?.speedMultiplier ?? 60}`
        : `En ligne (Temps réel ×1)${online.myBoat?.rank ? ` • #${online.myBoat.rank}` : ""}`;

  const renderPanelContent = () => {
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
            Prenez le départ de <strong>{online.activeRace.name}</strong> en temps réel (×1) avec
            bots et multijoueur.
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
              <ExternalLink className="h-4 w-4" /> Open in Browser to Sign In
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
              <div className="text-[10px] text-slate-400">Vitesse (BSP)</div>
              <div className="font-mono text-sm font-bold text-cyan-300">
                {displayBoat.speed.toFixed(1)} kt
              </div>
            </div>
            <div className="rounded-xl bg-ocean-900/90 p-2">
              <div className="text-[10px] text-slate-400">Vent (TWS/D)</div>
              <div className="font-mono text-xs font-bold text-white">
                {displayBoat.tws.toFixed(0)}kt / {Math.round(displayBoat.twd)}°
              </div>
            </div>
            <div className="rounded-xl bg-ocean-900/90 p-2">
              <div className="text-[10px] text-slate-400">Restant (DTF)</div>
              <div className="font-mono text-sm font-bold text-emerald-300">
                {displayBoat.dtf_nm.toFixed(0)} NM
              </div>
            </div>
          </div>

          <CompassControl
            boat={displayBoat}
            boatClass={displayRace.boat_class}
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
        <div className="rounded-xl border border-slate-800 bg-ocean-900/60 p-4 text-xs text-slate-300">
          Les <strong>ordres programmés</strong> (Heure / Waypoint) servent sur les grandes
          traversées <strong>en ligne (temps réel ×1)</strong> pour virer automatiquement pendant
          que vous n&apos;êtes pas devant l&apos;écran.
        </div>
      );
    }

    return (
      <OrdersPanel
        orders={displayOrders}
        pickingWaypoint={pickingWaypoint}
        pickedCoords={pickedCoords}
        onStartPickWaypoint={() => {
          setPickingWaypoint(true);
          setDrawerOpen(false);
        }}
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
          pickingWaypoint={pickingWaypoint}
          onMapClick={handleMapClick}
          onMapReady={setMapInstance}
        />
        <WindParticleLayer
          map={mapInstance}
          offsetHours={weatherOffsetHours}
          visible={windVisible}
          customGridProvider={viewMode === "tutorial" ? tutorial.gridProvider : undefined}
        />
      </div>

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
          speedMultiplier={tutorial.speedMultiplier}
          onTogglePause={tutorial.togglePause}
          onChangeSpeed={tutorial.setSpeedMultiplier}
          onFastForward30m={tutorial.fastForward30m}
          onSkipStep={tutorial.skipStep}
          onRestart={tutorial.resetMission}
          onExit={() => setViewMode("menu")}
        />
      )}

      {/* Solo Mode Speed Control Bar */}
      {viewMode === "solo" && solo.activeState && (
        <div className="pointer-events-auto absolute right-2.5 top-[68px] z-30 flex flex-wrap items-center gap-1.5 rounded-2xl border border-sky-400/40 bg-ocean-950/92 px-3 py-2 shadow-2xl backdrop-blur-md md:right-14 md:top-20">
          <span className="mr-1 font-mono text-xs font-bold text-sky-300">
            {formatSoloClock(solo.activeState.simTimeMs, solo.activeState.simStartMs)}
          </span>
          <button
            type="button"
            onClick={solo.togglePause}
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-700 bg-ocean-900 text-slate-200 hover:border-cyan-400"
            title={solo.activeState.paused ? "Reprendre" : "Pause"}
          >
            {solo.activeState.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          {[1, 10, 60, 180].map((mult) => (
            <button
              key={mult}
              type="button"
              onClick={() => solo.setSpeedMultiplier(mult)}
              className={`min-h-[36px] rounded-lg px-2 font-mono text-[11px] font-bold ${
                !solo.activeState?.paused && solo.activeState?.speedMultiplier === mult
                  ? "bg-sky-400 text-ocean-950"
                  : "border border-slate-700 bg-ocean-900 text-slate-300"
              }`}
            >
              ×{mult}
            </button>
          ))}
          <button
            type="button"
            onClick={solo.fastForward30m}
            className="flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 font-mono text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
          >
            <FastForward className="h-3.5 w-3.5" /> +30m
          </button>
        </div>
      )}

      {/* Picking waypoint floating banner */}
      {pickingWaypoint && (
        <div className="pointer-events-auto absolute left-1/2 top-20 z-40 -translate-x-1/2 rounded-full border border-amber-400 bg-ocean-950/95 px-4 py-2 text-xs font-bold text-amber-300 shadow-2xl">
          Touchez un point sur la carte pour placer le Waypoint
        </div>
      )}

      {/* Top Compact Instrument Bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-2.5 md:p-4">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode("menu")}
            title="Retour au menu principal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-2xl border border-cyan-500/35 bg-ocean-950/90 px-3 text-xs font-bold text-cyan-300 shadow-xl backdrop-blur-md transition hover:border-cyan-400 hover:bg-cyan-500/15"
          >
            <Home className="h-4 w-4" />
            <span className="hidden sm:inline">Menu</span>
          </button>

          <div className="min-w-0 rounded-2xl border border-slate-800 bg-ocean-950/88 px-3 py-1.5 shadow-xl backdrop-blur-md">
            <div className="truncate text-xs font-bold leading-tight text-white md:text-sm">
              {displayRace.name}
            </div>
            <div className="truncate text-[10px] text-cyan-300">{modeSubtitle}</div>
          </div>
        </div>

        {/* Compact Live Telemetry Strip on Desktop */}
        {displayBoat && (
          <div className="pointer-events-auto hidden items-center gap-4 rounded-2xl border border-slate-800 bg-ocean-950/88 px-4 py-2 font-mono text-xs shadow-xl backdrop-blur-md xl:flex">
            <span>
              <span className="text-slate-400">CAP </span>
              <strong className="text-white">{Math.round(displayBoat.heading)}°</strong>
            </span>
            <span>
              <span className="text-slate-400">TWA </span>
              <strong className="text-amber-300">{Math.round(displayBoat.twa)}°</strong>
            </span>
            <span>
              <span className="text-slate-400">VIT </span>
              <strong className="text-cyan-300">{displayBoat.speed.toFixed(1)} kt</strong>
            </span>
            <span>
              <span className="text-slate-400">VENT </span>
              <strong className="text-sky-300">{displayBoat.tws.toFixed(1)} kt</strong>
            </span>
            <span>
              <span className="text-slate-400">DTF </span>
              <strong className="text-emerald-300">{displayBoat.dtf_nm.toFixed(1)} NM</strong>
            </span>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setGlossaryOpen(true)}
            title="Glossaire nautique"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-ocean-950/88 px-2.5 text-xs font-semibold text-cyan-300 shadow-lg backdrop-blur-md hover:border-cyan-400"
          >
            <BookOpen className="h-4 w-4" />
            <span className="hidden sm:inline">Glossaire</span>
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

          {/* Stop / Abandon current race button */}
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
                title="Arrêter / abandonner cette course"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-ocean-950/88 px-2.5 text-xs font-semibold text-rose-300 shadow-lg backdrop-blur-md hover:bg-rose-500/20"
              >
                <Square className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Arrêter</span>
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
              <span className="hidden sm:inline">Google</span>
            </button>
          )}
        </div>
      </header>

      {/* Desktop Side Panel (>= 768px) */}
      <aside className="pointer-events-auto absolute bottom-4 left-4 top-20 z-20 hidden w-[336px] flex-col overflow-hidden rounded-2xl border border-cyan-500/20 bg-ocean-950/90 shadow-2xl backdrop-blur-md md:flex">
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

        <div className="flex-1 overflow-y-auto p-3.5">{renderPanelContent()}</div>
      </aside>

      {/* Weather Timeline Bar (Online & Solo modes) */}
      {viewMode !== "tutorial" && (
        <div
          className={`pointer-events-none absolute left-2.5 right-2.5 z-20 transition-all md:bottom-4 md:left-[368px] md:right-4 md:max-w-md ${
            drawerOpen ? "hidden md:block" : "bottom-[76px]"
          }`}
        >
          <WeatherTimeline
            offsetHours={weatherOffsetHours}
            onChange={setWeatherOffsetHours}
            windVisible={windVisible}
            onToggleWind={() => setWindVisible((v) => !v)}
          />
        </div>
      )}

      {/* Mobile Bottom Sheet (< 768px) */}
      <section
        className={`pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex flex-col rounded-t-3xl border-t border-cyan-500/25 bg-ocean-950/95 shadow-2xl backdrop-blur-md transition-all duration-200 md:hidden ${
          drawerOpen ? "max-h-[72dvh]" : "max-h-[68px]"
        }`}
      >
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className="flex min-h-[58px] w-full shrink-0 items-center justify-between px-4 py-2"
        >
          <div className="flex items-center gap-3 font-mono text-xs">
            <span className="font-bold text-white">
              CAP {displayBoat ? `${Math.round(displayBoat.heading)}°` : "---"}
            </span>
            <span className="font-bold text-cyan-300">
              {displayBoat ? `${displayBoat.speed.toFixed(1)} kt` : "-- kt"}
            </span>
            <span className="text-slate-400">
              VENT {displayBoat ? `${displayBoat.tws.toFixed(0)}kt` : "--"}
            </span>
          </div>
          <div className="flex items-center gap-1 text-xs font-semibold text-cyan-400">
            {drawerOpen ? (
              <>
                Replier <ChevronDown className="h-4 w-4" />
              </>
            ) : (
              <>
                Piloter <ChevronUp className="h-4 w-4" />
              </>
            )}
          </div>
        </button>

        {drawerOpen && (
          <>
            <div className="grid shrink-0 grid-cols-4 gap-1 border-y border-slate-800 px-2 py-1.5">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold ${
                    activeTab === t.id ? "bg-cyan-500/20 text-cyan-300" : "text-slate-400"
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto px-4 pb-6 pt-3">{renderPanelContent()}</div>
          </>
        )}
      </section>

      <GlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  );
};

export default App;
