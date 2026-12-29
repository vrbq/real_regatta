import React, { useState } from "react";
import {
  BookOpen,
  Compass,
  FastForward,
  Flag,
  Globe,
  GraduationCap,
  History,
  LogIn,
  LogOut,
  Play,
  Square,
  Trophy,
  Users,
} from "lucide-react";
import type { User as FirebaseUser } from "firebase/auth";
import { formatHistoricalDate, HISTORICAL_EDITIONS } from "../engine/historicalRaces";
import { RACES } from "../engine/sailing";
import type { HistoricalRaceState } from "../hooks/useHistoricalRace";
import type { SoloRaceState } from "../hooks/useSoloRaces";
import type { RaceSummary } from "../types";

interface HomeMenuProps {
  user: FirebaseUser | null;
  onlineRaces: RaceSummary[];
  soloMap: Record<string, SoloRaceState>;
  histMap: Record<string, HistoricalRaceState>;
  bestTutorialMinutes: number | null;
  onSignIn: () => void;
  onLogout: () => void;
  onOpenOnlineRace: (raceId: number, joinIfNeeded: boolean) => void;
  onAbandonOnlineRace: (raceId: number) => Promise<void>;
  onOpenSoloRace: (slug: string) => void;
  onStopSoloRace: (slug: string) => void;
  onOpenHistoricalRace: (slug: string) => void;
  onStopHistoricalRace: (slug: string) => void;
  onStartTutorial: () => void;
  onOpenGlossary: () => void;
  onSecretTap?: () => void;
}

function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}h${String(m).padStart(2, "0")}`;
}

export const HomeMenu: React.FC<HomeMenuProps> = ({
  user,
  onlineRaces,
  soloMap,
  histMap,
  bestTutorialMinutes,
  onSignIn,
  onLogout,
  onOpenOnlineRace,
  onAbandonOnlineRace,
  onOpenSoloRace,
  onStopSoloRace,
  onOpenHistoricalRace,
  onStopHistoricalRace,
  onStartTutorial,
  onOpenGlossary,
  onSecretTap,
}) => {
  const [confirmStopKey, setConfirmStopKey] = useState<string | null>(null);

  return (
    <div className="h-dvh w-full overflow-y-auto bg-gradient-to-b from-ocean-950 via-[#081d38] to-ocean-950 text-slate-100">
      <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
        {/* Top Hero Header */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-cyan-500/20 pb-6">
          <div
            onClick={onSecretTap}
            className="flex cursor-pointer select-none items-center gap-3.5"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/40">
              <Compass className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
                Offshore 2D
              </h1>
              <p className="text-xs text-cyan-200/80 md:text-sm">
                Course au large 100 % fair-play — jouable sur téléphone &amp; ordinateur
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-700/80 bg-ocean-900/80 px-3 py-2">
                <div className="text-right">
                  <div className="text-xs font-bold text-white">
                    {user.displayName || user.email?.split("@")[0] || "Skipper"}
                  </div>
                  <div className="text-[10px] text-emerald-300">Connecté • Partie synchronisée</div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Déconnexion"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:border-rose-400 hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-cyan-500 px-4 text-xs font-bold text-ocean-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400"
              >
                <LogIn className="h-4 w-4" /> Connexion Google
              </button>
            )}
          </div>
        </header>

        {/* Quick Action Cards: Tutoriel + Glossaire */}
        <section className="mb-8 grid gap-4 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-2xl border border-amber-400/45 bg-gradient-to-br from-amber-500/18 via-ocean-900/90 to-ocean-950 p-5 shadow-xl">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                  <GraduationCap className="h-3.5 w-3.5" /> Idéal pour débuter
                </span>
                {bestTutorialMinutes !== null && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-emerald-300">
                    <Trophy className="h-3.5 w-3.5" /> Record : {formatDuration(bestTutorialMinutes)}
                  </span>
                )}
              </div>
              <h2 className="text-lg font-bold text-white">Apprendre en jouant : Marseille → Ajaccio</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Pas besoin d&apos;être marin ! Le jeu vous guide étape par étape : tourner la barre,
                éviter le vent de face, choisir la bonne voile et profiter du Mistral.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartTutorial}
              className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 text-sm font-bold text-ocean-950 shadow transition hover:bg-amber-300"
            >
              <Play className="h-4 w-4" />
              {bestTutorialMinutes !== null ? "Rejouer le tutoriel" : "Commencer le tutoriel guidé"}
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/10 via-ocean-900/90 to-ocean-950 p-5 shadow-xl">
            <div>
              <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-cyan-500/20 px-2.5 py-1 text-[11px] font-bold text-cyan-300">
                <BookOpen className="h-3.5 w-3.5" /> Petit guide illustré
              </span>
              <h2 className="text-lg font-bold text-white">Comprendre les bases de la voile</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Tout en français simple : quand utiliser chaque voile (Foc, Code 0, Gennaker,
                Spinnaker) et comment lire la direction du vent sur la carte.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenGlossary}
              className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-500/15 text-sm font-bold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              <BookOpen className="h-4 w-4" /> Ouvrir le guide
            </button>
          </div>
        </section>

        {/* Course Historique Section (Vendée Globe 2024-2025) */}
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-white md:text-lg">
              <History className="h-5 w-5 text-purple-400" />
              Course Historique — Mesurez-vous aux vrais skippers
            </h2>
            <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-bold text-purple-200 ring-1 ring-purple-400/40">
              Édition 2024-2025
            </span>
          </div>

          <div className="grid gap-4">
            {HISTORICAL_EDITIONS.map((ed) => {
              const saved = histMap[ed.slug];
              const stopKey = `hist-${ed.slug}`;
              return (
                <div
                  key={ed.slug}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-purple-400/40 bg-gradient-to-br from-purple-500/15 via-ocean-900/90 to-ocean-950 p-5 shadow-xl md:flex-row md:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                        🏆 Record : Charlie Dalin (64j 19h 22m)
                      </span>
                      <span className="text-[11px] font-semibold text-purple-200">
                        {ed.subtitle}
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-white">{ed.name}</h3>
                    <p className="text-xs leading-relaxed text-slate-300">{ed.description}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-slate-300">
                      {ed.competitors.slice(0, 6).map((c) => (
                        <span
                          key={c.id}
                          className="rounded-lg border border-slate-700/80 bg-ocean-950/70 px-2 py-0.5"
                        >
                          {c.flag} {c.skipper} ({c.officialTimeLabel})
                        </span>
                      ))}
                      <span className="rounded-lg bg-ocean-950/50 px-2 py-0.5 text-purple-300">
                        +{ed.competitors.length - 6} autres skippers…
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col gap-2 md:w-64">
                    {saved && (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-center font-mono text-xs font-bold text-emerald-200">
                        En cours : {formatHistoricalDate(saved.simTimeMs, saved.simStartMs)} •{" "}
                        {Math.round(saved.boat.dtf_nm)} MN
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenHistoricalRace(ed.slug)}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-purple-400 text-sm font-extrabold text-ocean-950 shadow-lg shadow-purple-500/20 transition hover:bg-purple-300"
                    >
                      {saved ? (
                        <>
                          <Play className="h-4 w-4" /> Reprendre la traversée
                        </>
                      ) : (
                        <>
                          <Flag className="h-4 w-4" /> Départ 10 nov. 2024
                        </>
                      )}
                    </button>

                    {saved &&
                      (confirmStopKey === stopKey ? (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmStopKey(null);
                              onStopHistoricalRace(ed.slug);
                            }}
                            className="min-h-[38px] flex-1 rounded-lg bg-rose-500 text-xs font-bold text-white"
                          >
                            Confirmer l&apos;arrêt
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmStopKey(null)}
                            className="min-h-[38px] rounded-lg border border-slate-700 px-3 text-xs text-slate-300"
                          >
                            Non
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmStopKey(stopKey)}
                          className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                        >
                          <Square className="h-3.5 w-3.5" /> Arrêter cette course
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 1: Online Multiplayer Real-Time Races (x1, Bots + Players) */}
        <section className="mb-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-emerald-400" />
              <h2 className="text-base font-bold text-white md:text-lg">
                Courses en ligne — Temps réel (×1) • Bots &amp; Multijoueur
              </h2>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              Sync PC &amp; Téléphone
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {onlineRaces.map((r) => {
              const confirmKey = `online-${r.id}`;
              return (
                <div
                  key={r.id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 shadow-lg transition ${
                    r.joined
                      ? "border-emerald-400/50 bg-emerald-500/10"
                      : "border-slate-800 bg-ocean-900/75"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-white">{r.name}</h3>
                      {r.joined && (
                        <span className="shrink-0 rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          EN COURS
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 uppercase text-cyan-300">
                        {r.boat_class}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                        Temps réel ×1
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                        {r.boat_count} bateaux
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-400">{r.description}</p>
                  </div>

                  <div className="mt-4 space-y-2">
                    {r.joined ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenOnlineRace(r.id, false)}
                          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-xs font-bold text-ocean-950 hover:bg-emerald-400"
                        >
                          <Play className="h-4 w-4" /> Reprendre la traversée
                        </button>
                        {confirmStopKey === confirmKey ? (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                setConfirmStopKey(null);
                                await onAbandonOnlineRace(r.id);
                              }}
                              className="min-h-[38px] flex-1 rounded-lg bg-rose-500 text-[11px] font-bold text-white hover:bg-rose-400"
                            >
                              Confirmer l&apos;arrêt
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmStopKey(null)}
                              className="min-h-[38px] rounded-lg border border-slate-700 px-2.5 text-[11px] text-slate-300"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmStopKey(confirmKey)}
                            className="flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            <Square className="h-3.5 w-3.5" /> Arrêter cette course
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenOnlineRace(r.id, true)}
                        className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-500 text-xs font-bold text-ocean-950 hover:bg-cyan-400"
                      >
                        <Flag className="h-4 w-4" />
                        {user ? "Prendre le départ" : "Se connecter & Partir"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 2: Solo Mode Races (Changeable Speed, Local Save) */}
        <section className="space-y-3 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FastForward className="h-5 w-5 text-sky-400" />
              <h2 className="text-base font-bold text-white md:text-lg">
                Mode Solo — Vitesse changeable (×1 à ×180, Pause, +30m)
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
              <Globe className="h-3 w-3" /> Sans compte requis
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {RACES.map((r) => {
              const saved = soloMap[r.slug];
              const confirmKey = `solo-${r.slug}`;
              return (
                <div
                  key={r.slug}
                  className={`flex flex-col justify-between rounded-2xl border p-4 shadow-lg transition ${
                    saved
                      ? "border-sky-400/50 bg-sky-500/10"
                      : "border-slate-800 bg-ocean-900/75"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-white">{r.name}</h3>
                      {saved && (
                        <span className="shrink-0 rounded-full bg-sky-500/25 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                          EN COURS
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 uppercase text-cyan-300">
                        {r.boat_class}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                        Vitesse libre
                      </span>
                      {saved && (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-emerald-300">
                          DTF {saved.boat.dtf_nm.toFixed(0)} NM
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-slate-400">{r.description}</p>
                  </div>

                  <div className="mt-4 space-y-2">
                    {saved ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenSoloRace(r.slug)}
                          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-400 text-xs font-bold text-ocean-950 hover:bg-sky-300"
                        >
                          <Play className="h-4 w-4" /> Reprendre en Solo
                        </button>
                        {confirmStopKey === confirmKey ? (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmStopKey(null);
                                onStopSoloRace(r.slug);
                              }}
                              className="min-h-[38px] flex-1 rounded-lg bg-rose-500 text-[11px] font-bold text-white hover:bg-rose-400"
                            >
                              Confirmer l&apos;arrêt
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmStopKey(null)}
                              className="min-h-[38px] rounded-lg border border-slate-700 px-2.5 text-[11px] text-slate-300"
                            >
                              Annuler
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmStopKey(confirmKey)}
                            className="flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            <Square className="h-3.5 w-3.5" /> Arrêter cette course
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenSoloRace(r.slug)}
                        className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
                      >
                        <Play className="h-4 w-4" /> Démarrer en Solo
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
