import React from "react";
import { AlertTriangle, Flag, Trophy } from "lucide-react";
import type { Boat } from "../types";

interface LeaderboardPanelProps {
  fleet: Boat[];
  myBoatId: number | null;
  totalCheckpoints: number;
  onFocusBoat?: (boat: Boat) => void;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  fleet,
  myBoatId,
  totalCheckpoints,
  onFocusBoat,
}) => {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-300">
          <Trophy className="h-3.5 w-3.5 text-amber-400" /> Classement ({fleet.length})
        </span>
        <span>DTF (NM)</span>
      </div>

      <div className="space-y-1.5">
        {fleet.map((b) => {
          const isMe = b.id === myBoatId;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onFocusBoat?.(b)}
              className={`flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                isMe
                  ? "border-cyan-400/50 bg-cyan-500/15"
                  : "border-slate-800 bg-ocean-900/60 hover:border-slate-700"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                    b.rank === 1
                      ? "bg-amber-400 text-ocean-950"
                      : isMe
                        ? "bg-cyan-400 text-ocean-950"
                        : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {b.rank ?? "-"}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 truncate text-xs font-bold text-white">
                    <span className="truncate">{b.name}</span>
                    {isMe && (
                      <span className="rounded bg-cyan-400/20 px-1 text-[9px] text-cyan-300">VOUS</span>
                    )}
                    {b.is_bot && (
                      <span className="rounded bg-slate-700 px-1 text-[9px] text-slate-300">BOT</span>
                    )}
                    {b.is_grounded && <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />}
                    {b.finish_time && <Flag className="h-3.5 w-3.5 text-emerald-400" />}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400">
                    {b.speed.toFixed(1)} kt • Porte {Math.min(b.next_checkpoint_idx, totalCheckpoints)}/{totalCheckpoints}
                  </div>
                </div>
              </div>

              <div className="shrink-0 text-right font-mono text-xs font-bold text-cyan-300">
                {b.finish_time ? "ARRIVÉ" : `${b.dtf_nm.toFixed(1)}`}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
