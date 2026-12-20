import React, { useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { ChevronDown, ChevronUp, Compass, LogOut, Navigation, Wind } from "lucide-react";
import { AuthGate } from "./components/AuthGate";
import { NauticalMap } from "./components/NauticalMap";
import { WeatherTimeline } from "./components/WeatherTimeline";
import { WindParticleLayer } from "./components/WindParticleLayer";
import { useAuth } from "./hooks/useAuth";

export const App: React.FC = () => {
  const { user, loading, login, register, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mapInstance, setMapInstance] = useState<MapLibreMap | null>(null);
  const [weatherOffsetHours, setWeatherOffsetHours] = useState(0);
  const [windVisible, setWindVisible] = useState(true);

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

  if (!user) {
    return <AuthGate onLogin={login} onRegister={register} />;
  }

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ocean-950 text-slate-100">
      {/* Fullscreen Map + Wind Particle Overlay */}
      <div className="absolute inset-0">
        <NauticalMap onMapReady={setMapInstance} />
        <WindParticleLayer map={mapInstance} offsetHours={weatherOffsetHours} visible={windVisible} />
      </div>

      {/* Top Compact Instrument Bar (Mobile + Desktop) */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-2.5 md:p-4">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-cyan-500/25 bg-ocean-950/85 px-3.5 py-2 shadow-xl backdrop-blur-md">
          <Compass className="h-5 w-5 text-cyan-400" />
          <div>
            <div className="text-sm font-bold leading-tight text-white">Offshore 2D</div>
            <div className="text-[11px] text-cyan-300">{user.username}</div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={logout}
            title="Changer de compte / Déconnexion"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-ocean-950/85 px-3 text-xs font-medium text-slate-300 shadow-lg backdrop-blur-md transition hover:border-rose-400/50 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Déconnexion</span>
          </button>
        </div>
      </header>

      {/* Desktop Side Panel (>= 768px) */}
      <aside className="pointer-events-auto absolute bottom-4 left-4 top-20 z-20 hidden w-80 flex-col gap-3 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-ocean-950/85 p-4 shadow-2xl backdrop-blur-md md:flex">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Poste de barre
          </span>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
            Connecté
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-ocean-900/80 p-3">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
              <Navigation className="h-3.5 w-3.5 text-cyan-400" /> HDG
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-white">---°</div>
          </div>
          <div className="rounded-xl bg-ocean-900/80 p-3">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400">
              <Wind className="h-3.5 w-3.5 text-sky-400" /> TWS
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-white">-- kt</div>
          </div>
        </div>
      </aside>

      {/* Weather Timeline Bar (Bottom right on Desktop, Above Bottom Sheet on Mobile) */}
      <div className="pointer-events-none absolute bottom-[84px] left-2.5 right-2.5 z-20 md:bottom-4 md:left-[344px] md:right-4 md:max-w-md">
        <WeatherTimeline
          offsetHours={weatherOffsetHours}
          onChange={setWeatherOffsetHours}
          windVisible={windVisible}
          onToggleWind={() => setWindVisible((v) => !v)}
        />
      </div>

      {/* Mobile Bottom Sheet (< 768px) */}
      <section
        className={`pointer-events-auto absolute inset-x-0 bottom-0 z-30 flex flex-col rounded-t-3xl border-t border-cyan-500/25 bg-ocean-950/92 shadow-2xl backdrop-blur-md transition-all duration-200 md:hidden ${
          drawerOpen ? "max-h-[68dvh]" : "max-h-[76px]"
        }`}
      >
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className="flex min-h-[56px] w-full items-center justify-between px-4 py-2"
        >
          <div className="flex items-center gap-3 text-left">
            <span className="font-mono text-sm font-bold text-cyan-300">HDG ---°</span>
            <span className="font-mono text-sm text-slate-300">TWS -- kt</span>
          </div>
          <div className="flex items-center gap-1 text-xs font-medium text-cyan-400">
            {drawerOpen ? (
              <>
                Replier <ChevronDown className="h-4 w-4" />
              </>
            ) : (
              <>
                Barre <ChevronUp className="h-4 w-4" />
              </>
            )}
          </div>
        </button>

        {drawerOpen && (
          <div className="overflow-y-auto px-4 pb-6 pt-1 text-sm text-slate-300">
            Panneau tactile mobile prêt (compas, polaire, ordres et classement).
          </div>
        )}
      </section>
    </div>
  );
};

export default App;
