import React from "react";
import { Compass, Flag, X } from "lucide-react";
import type { RaceSummary } from "../types";

interface RaceSelectorModalProps {
  open: boolean;
  races: RaceSummary[];
  activeRaceId: number | null;
  onClose: () => void;
  onSelect: (raceId: number) => void;
  onJoin: (raceId: number) => void;
}

export const RaceSelectorModal: React.FC<RaceSelectorModalProps> = ({
  open,
  races,
  activeRaceId,
  onClose,
  onSelect,
  onJoin,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-cyan-500/30 bg-ocean-900 p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white">Courses disponibles</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-ocean-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          {races.map((r) => (
            <div
              key={r.id}
              className={`rounded-xl border p-4 transition ${
                r.id === activeRaceId
                  ? "border-cyan-400/60 bg-cyan-500/10"
                  : "border-slate-800 bg-ocean-950/70"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-white">{r.name}</h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 uppercase text-cyan-300">
                      {r.boat_class}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                      Vitesse ×{r.time_scale}
                    </span>
                    <span className="text-slate-400">{r.boat_count} bateaux</span>
                  </div>
                </div>
                {r.joined && (
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    ENGAGÉ
                  </span>
                )}
              </div>

              <p className="mt-2 text-xs text-slate-400">{r.description}</p>

              <div className="mt-3 flex gap-2">
                {r.joined ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(r.id);
                      onClose();
                    }}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-500 text-xs font-bold text-ocean-950 hover:bg-cyan-400"
                  >
                    <Flag className="h-4 w-4" /> Reprendre cette course
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onJoin(r.id);
                        onClose();
                      }}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-xs font-bold text-ocean-950 hover:bg-emerald-400"
                    >
                      <Flag className="h-4 w-4" /> Rejoindre le départ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(r.id);
                        onClose();
                      }}
                      className="min-h-[44px] rounded-xl border border-slate-700 px-3 text-xs font-semibold text-slate-300 hover:bg-ocean-800"
                    >
                      Observer
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
