import React, { useCallback, useEffect, useState } from "react";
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
  Flag,
  LogIn,
  LogOut,
  Map as MapIcon,
  Trophy,
} from "lucide-react";
import { CompassControl } from "./components/CompassControl";
import { LeaderboardPanel } from "./components/LeaderboardPanel";
import { NauticalMap } from "./components/NauticalMap";
import { OrdersPanel } from "./components/OrdersPanel";
import { PolarChart } from "./components/PolarChart";
import { RaceSelectorModal } from "./components/RaceSelectorModal";
import { SailingTutorialModal } from "./components/SailingTutorialModal";
import { WeatherTimeline } from "./components/WeatherTimeline";
import { WindParticleLayer } from "./components/WindParticleLayer";
import { useFirebaseAuth } from "./hooks/useFirebaseAuth";
import { useFirestoreRace } from "./hooks/useFirestoreRace";

type PanelTab = "helm" | "polar" | "orders" | "fleet";

export const App: React.FC = () => {
  const { user, loading, authError, needsBrowserFallback, signInWithGoogle, logout } =
    useFirebaseAuth();

  const {
    races,
    activeRace,
    activeRaceId,
    selectRace,
    fleet,
    myBoat,
    myTrack,
    myOrders,
    projection,
    polar,
    joinRace,
    updateControl,
    createOrder,
    deleteOrder,
  } = useFirestoreRace(user, signInWithGoogle);

  const [mapInstance, setMapInstance] = useState<MapLibreMap | null>(null);
  const [weatherOffsetHours, setWeatherOffsetHours] = useState(0);
  const [windVisible, setWindVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PanelTab>("helm");
  const [raceModalOpen, setRaceModalOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(() => {
    try {
      return localStorage.getItem("offshore2d_tuto_seen") !== "1";
    } catch {
      return false;
    }
  });
  const [pickingWaypoint, setPickingWaypoint] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lon: number } | null>(null);

  const handleCloseTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      localStorage.setItem("offshore2d_tuto_seen", "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  const focusCoords = useCallback(
    (lat: number, lon: number, zoom?: number) => {
      if (!mapInstance) return;
      mapInstance.flyTo({
        center: [lon, lat],
        zoom: zoom ?? Math.max(mapInstance.getZoom(), 6),
        duration: 700,
      });
    },
    [mapInstance]
  );

  // Fly to boat or race start whenever active race changes
  useEffect(() => {
    if (!mapInstance || !activeRace) return;
    const targetZoom = activeRace.slug === "sprint-manche-bretagne" ? 7 : 4.5;
    if (myBoat) {
      focusCoords(myBoat.lat, myBoat.lon, targetZoom);
    } else {
      focusCoords(activeRace.start.lat, activeRace.start.lon, targetZoom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapInstance, activeRace.id]);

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

  const tabs: { id: PanelTab; label: string; icon: React.ReactNode }[] = [
    { id: "helm", label: "Barre", icon: <Compass className="h-4 w-4" /> },
    { id: "polar", label: "Polaire", icon: <Activity className="h-4 w-4" /> },
    { id: "orders", label: "Ordres", icon: <Clock className="h-4 w-4" /> },
    { id: "fleet", label: "Flotte", icon: <Trophy className="h-4 w-4" /> },
  ];

  const skipperLabel = user
    ? user.displayName || user.email?.split("@")[0] || "Skipper"
    : "Mode visiteur";

  const renderPanelContent = () => {
    if (activeTab === "fleet") {
      return (
        <LeaderboardPanel
          fleet={fleet}
          myBoatId={myBoat?.id ?? null}
          totalCheckpoints={activeRace.checkpoints.length}
          onFocusBoat={(b) => focusCoords(b.lat, b.lon)}
        />
      );
    }

    if (!myBoat) {
      return (
        <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
          <p className="text-xs text-slate-200">
            Prenez le départ de <strong>{activeRace.name}</strong> ({activeRace.boat_class.toUpperCase()})
            et retrouvez votre bateau en temps réel sur téléphone et ordinateur.
          </p>
          <button
            type="button"
            onClick={() => void joinRace(activeRace.id)}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 text-xs font-bold text-ocean-950 hover:bg-emerald-400"
          >
            <Flag className="h-4 w-4" />
            {user ? "Rejoindre le départ" : "Se connecter avec Google & Partir"}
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
              <div className="text-[10px] text-slate-400">BSP</div>
              <div className="font-mono text-sm font-bold text-cyan-300">
                {myBoat.speed.toFixed(1)} kt
              </div>
            </div>
            <div className="rounded-xl bg-ocean-900/90 p-2">
              <div className="text-[10px] text-slate-400">TWS / TWD</div>
              <div className="font-mono text-xs font-bold text-white">
                {myBoat.tws.toFixed(0)}kt / {Math.round(myBoat.twd)}°
              </div>
            </div>
            <div className="rounded-xl bg-ocean-900/90 p-2">
              <div className="text-[10px] text-slate-400">DTF</div>
              <div className="font-mono text-sm font-bold text-emerald-300">
                {myBoat.dtf_nm.toFixed(0)} NM
              </div>
            </div>
          </div>

          <CompassControl boat={myBoat} onUpdateControl={updateControl} />
        </div>
      );
    }

    if (activeTab === "polar") {
      return (
        <PolarChart
          polar={polar}
          onSelectVmgTwa={(twa) => {
            void updateControl({ mode: "TWA", target_value: twa });
          }}
        />
      );
    }

    return (
      <OrdersPanel
        orders={myOrders}
        pickingWaypoint={pickingWaypoint}
        pickedCoords={pickedCoords}
        onStartPickWaypoint={() => {
          setPickingWaypoint(true);
          setDrawerOpen(false);
        }}
        onCreateOrder={async (payload) => {
          await createOrder(payload);
          setPickingWaypoint(false);
          setPickedCoords(null);
        }}
        onDeleteOrder={deleteOrder}
      />
    );
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ocean-950 text-slate-100">
      {/* Fullscreen Map + Wind Particle Overlay */}
      <div className="absolute inset-0">
        <NauticalMap
          checkpoints={activeRace.checkpoints}
          fleet={fleet}
          myBoatId={myBoat?.id ?? null}
          myTrack={myTrack}
          projection={projection}
          orders={myOrders}
          pickingWaypoint={pickingWaypoint}
          onMapClick={handleMapClick}
          onMapReady={setMapInstance}
        />
        <WindParticleLayer
          map={mapInstance}
          offsetHours={weatherOffsetHours}
          visible={windVisible}
        />
      </div>

      {/* Picking waypoint floating banner */}
      {pickingWaypoint && (
        <div className="pointer-events-auto absolute left-1/2 top-20 z-40 -translate-x-1/2 rounded-full border border-amber-400 bg-ocean-950/95 px-4 py-2 text-xs font-bold text-amber-300 shadow-2xl">
          Touchez un point sur la carte pour placer le Waypoint
        </div>
      )}

      {/* Top Compact Instrument Bar (Mobile + Desktop) */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-2.5 md:p-4">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setRaceModalOpen(true)}
            className="flex min-h-[44px] min-w-0 items-center gap-2 rounded-2xl border border-cyan-500/30 bg-ocean-950/88 px-3 py-1.5 text-left shadow-xl backdrop-blur-md transition hover:border-cyan-400"
          >
            <MapIcon className="h-4 w-4 shrink-0 text-cyan-400" />
            <div className="min-w-0">
              <div className="truncate text-xs font-bold leading-tight text-white md:text-sm">
                {activeRace.name}
              </div>
              <div className="truncate text-[10px] text-cyan-300">
                {skipperLabel}
                {myBoat?.rank ? ` • #${myBoat.rank}` : ""}
                {` • ×${activeRace.time_scale}`}
              </div>
            </div>
          </button>
        </div>

        {/* Compact Live Telemetry Strip on Desktop */}
        {myBoat && (
          <div className="pointer-events-auto hidden items-center gap-4 rounded-2xl border border-slate-800 bg-ocean-950/88 px-4 py-2 font-mono text-xs shadow-xl backdrop-blur-md lg:flex">
            <span>
              <span className="text-slate-400">HDG </span>
              <strong className="text-white">{Math.round(myBoat.heading)}°</strong>
            </span>
            <span>
              <span className="text-slate-400">TWA </span>
              <strong className="text-amber-300">{Math.round(myBoat.twa)}°</strong>
            </span>
            <span>
              <span className="text-slate-400">BSP </span>
              <strong className="text-cyan-300">{myBoat.speed.toFixed(1)} kt</strong>
            </span>
            <span>
              <span className="text-slate-400">TWS </span>
              <strong className="text-sky-300">{myBoat.tws.toFixed(1)} kt</strong>
            </span>
            <span>
              <span className="text-slate-400">DTF </span>
              <strong className="text-emerald-300">{myBoat.dtf_nm.toFixed(1)} NM</strong>
            </span>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTutorialOpen(true)}
            title="Guide du débutant : vent, allures et voiles"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-ocean-950/88 px-2.5 text-xs font-semibold text-cyan-300 shadow-lg backdrop-blur-md transition hover:border-cyan-400 hover:bg-cyan-500/15"
          >
            <BookOpen className="h-4 w-4" />
            <span className="hidden sm:inline">Tuto</span>
          </button>
          {myBoat && (
            <button
              type="button"
              onClick={() => focusCoords(myBoat.lat, myBoat.lon)}
              title="Centrer sur mon bateau"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-700/80 bg-ocean-950/88 text-cyan-300 shadow-lg backdrop-blur-md hover:border-cyan-400"
            >
              <Crosshair className="h-4 w-4" />
            </button>
          )}
          {user ? (
            <button
              type="button"
              onClick={() => void logout()}
              title="Déconnexion"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-ocean-950/88 px-2.5 text-xs font-medium text-slate-300 shadow-lg backdrop-blur-md transition hover:border-rose-400/50 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-3 text-xs font-bold text-ocean-950 shadow-lg transition hover:bg-cyan-400"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign in with Google</span>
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

      {/* Weather Timeline Bar (Bottom right on Desktop, Above Bottom Sheet on Mobile) */}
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
              HDG {myBoat ? `${Math.round(myBoat.heading)}°` : "---"}
            </span>
            <span className="font-bold text-cyan-300">
              {myBoat ? `${myBoat.speed.toFixed(1)} kt` : "-- kt"}
            </span>
            <span className="text-slate-400">
              TWS {myBoat ? `${myBoat.tws.toFixed(0)}kt` : "--"}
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
                    activeTab === t.id
                      ? "bg-cyan-500/20 text-cyan-300"
                      : "text-slate-400"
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

      <RaceSelectorModal
        open={raceModalOpen}
        races={races}
        activeRaceId={activeRaceId}
        onClose={() => setRaceModalOpen(false)}
        onSelect={(id) => selectRace(id)}
        onJoin={(id) => void joinRace(id)}
      />

      <SailingTutorialModal open={tutorialOpen} onClose={handleCloseTutorial} />
    </div>
  );
};

export default App;
