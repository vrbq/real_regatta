import React, { useState } from "react";
import { Anchor, Compass, Lock, User as UserIcon } from "lucide-react";

interface AuthGateProps {
  onLogin: (username: string, pin: string) => Promise<unknown>;
  onRegister: (username: string, pin: string) => Promise<unknown>;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onLogin, onRegister }) => {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (username.trim().length < 2) {
      setError("Pseudo requis (2 caractères minimum).");
      return;
    }
    if (pin.length < 4) {
      setError("Code PIN / mot de passe requis (4 caractères minimum).");
      return;
    }
    setSubmitting(true);
    try {
      if (mode === "login") {
        await onLogin(username.trim(), pin);
      } else {
        await onRegister(username.trim(), pin);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur d'authentification");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-dvh w-full items-center justify-center bg-gradient-to-b from-ocean-950 via-ocean-900 to-ocean-950 p-4">
      <div className="w-full max-w-md rounded-2xl border border-cyan-500/20 bg-ocean-900/90 p-6 shadow-2xl backdrop-blur-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-400/30">
            <Compass className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Offshore 2D</h1>
          <p className="mt-1 text-sm text-slate-400">
            Régate hauturière 100 % fair-play — retrouvez votre bateau sur téléphone et ordinateur.
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-ocean-950/70 p-1">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`min-h-[44px] rounded-lg text-sm font-semibold transition ${
              mode === "login"
                ? "bg-cyan-500 text-ocean-950 shadow"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`min-h-[44px] rounded-lg text-sm font-semibold transition ${
              mode === "register"
                ? "bg-cyan-500 text-ocean-950 shadow"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Nouveau skipper
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400">
              Pseudo skipper
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoComplete="username"
                placeholder="ex: SkipperAlex"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-700 bg-ocean-950/80 pl-10 pr-4 text-base text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400">
              Code PIN / mot de passe (4+ car.)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="••••"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-700 bg-ocean-950/80 pl-10 pr-4 text-base text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-sm text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 text-base font-bold text-ocean-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            <Anchor className="h-5 w-5" />
            {submitting
              ? "Connexion..."
              : mode === "login"
                ? "Reprendre la barre"
                : "Créer mon compte skipper"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-500">
          Sans email • Session conservée 30 jours • Sync instantanée VPN mobile &amp; PC
        </p>
      </div>
    </div>
  );
};
