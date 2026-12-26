import React, { useState } from "react";
import { Clock, MapPin, Plus, Trash2 } from "lucide-react";
import type { ScheduledOrder } from "../types";

interface OrdersPanelProps {
  orders: ScheduledOrder[];
  pickingWaypoint: boolean;
  pickedCoords: { lat: number; lon: number } | null;
  onStartPickWaypoint: () => void;
  onCreateOrder: (payload: {
    order_type: "TIME" | "WAYPOINT";
    execute_at?: string;
    waypoint_lat?: number;
    waypoint_lon?: number;
    mode: "HDG" | "TWA";
    target_value: number;
  }) => Promise<void>;
  onDeleteOrder: (orderId: number) => Promise<void>;
}

export const OrdersPanel: React.FC<OrdersPanelProps> = ({
  orders,
  pickingWaypoint,
  pickedCoords,
  onStartPickWaypoint,
  onCreateOrder,
  onDeleteOrder,
}) => {
  const [orderType, setOrderType] = useState<"TIME" | "WAYPOINT">("TIME");
  const [delayMinutes, setDelayMinutes] = useState<number>(60);
  const [mode, setMode] = useState<"HDG" | "TWA">("HDG");
  const [targetValue, setTargetValue] = useState<number>(240);
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (orderType === "WAYPOINT" && !pickedCoords) return;
    setSaving(true);
    try {
      if (orderType === "TIME") {
        const executeAt = new Date(Date.now() + delayMinutes * 60_000).toISOString();
        await onCreateOrder({
          order_type: "TIME",
          execute_at: executeAt,
          mode,
          target_value: targetValue,
        });
      } else if (pickedCoords) {
        await onCreateOrder({
          order_type: "WAYPOINT",
          waypoint_lat: pickedCoords.lat,
          waypoint_lon: pickedCoords.lon,
          mode,
          target_value: targetValue,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <form onSubmit={handleAdd} className="space-y-2.5 rounded-xl border border-slate-800 bg-ocean-900/70 p-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setOrderType("TIME")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold ${
              orderType === "TIME" ? "bg-cyan-500 text-ocean-950" : "bg-ocean-950 text-slate-300"
            }`}
          >
            <Clock className="h-3.5 w-3.5" /> Programmé (Heure)
          </button>
          <button
            type="button"
            onClick={() => setOrderType("WAYPOINT")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold ${
              orderType === "WAYPOINT" ? "bg-cyan-500 text-ocean-950" : "bg-ocean-950 text-slate-300"
            }`}
          >
            <MapPin className="h-3.5 w-3.5" /> Point de passage
          </button>
        </div>

        {orderType === "TIME" ? (
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Exécuter dans</label>
            <div className="grid grid-cols-4 gap-1">
              {[15, 60, 180, 360].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDelayMinutes(m)}
                  className={`min-h-[40px] rounded-lg font-mono text-xs font-semibold ${
                    delayMinutes === m
                      ? "bg-cyan-500/25 text-cyan-300 ring-1 ring-cyan-400"
                      : "bg-ocean-950 text-slate-400"
                  }`}
                >
                  {m < 60 ? `+${m}m` : `+${m / 60}h`}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onStartPickWaypoint}
              className={`min-h-[44px] w-full rounded-lg border text-xs font-semibold transition ${
                pickingWaypoint
                  ? "border-amber-400 bg-amber-500/20 text-amber-200 animate-pulse"
                  : "border-cyan-500/40 bg-ocean-950 text-cyan-300 hover:bg-ocean-800"
              }`}
            >
              {pickingWaypoint
                ? "Touchez un point sur la carte..."
                : pickedCoords
                  ? `Point : ${pickedCoords.lat.toFixed(2)}°, ${pickedCoords.lon.toFixed(2)}° (changer)`
                  : "Choisir le point sur la carte"}
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Mode</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "HDG" | "TWA")}
              className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-ocean-950 px-2.5 text-xs font-bold text-white"
            >
              <option value="HDG">Cap fixe</option>
              <option value="TWA">Angle au vent</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              Cible ({mode === "HDG" ? "0..359°" : "-180..180°"})
            </label>
            <input
              type="number"
              value={targetValue}
              onChange={(e) => setTargetValue(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-ocean-950 px-2.5 font-mono text-sm font-bold text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || (orderType === "WAYPOINT" && !pickedCoords)}
          className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-500 text-xs font-bold text-ocean-950 transition hover:bg-cyan-400 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" /> Ajouter l&apos;ordre
        </button>
      </form>

      {/* Active & Past Orders */}
      <div className="space-y-1.5">
        {orders.length === 0 ? (
          <p className="text-center text-xs text-slate-500">Aucun ordre programmé.</p>
        ) : (
          orders.map((o) => (
            <div
              key={o.id}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                o.executed
                  ? "border-slate-800 bg-ocean-950/50 text-slate-500"
                  : "border-cyan-500/25 bg-ocean-900/80 text-slate-200"
              }`}
            >
              <div className="min-w-0">
                <div className="font-semibold">
                  {o.order_type === "TIME" ? "⏱ " : "📍 "}
                  {o.mode === "HDG" ? "Cap" : "Angle vent"} {o.target_value}°
                  {o.executed && <span className="ml-1.5 text-[10px] text-emerald-400">(Exécuté)</span>}
                </div>
                <div className="truncate font-mono text-[10px] text-slate-400">
                  {o.order_type === "TIME" && o.execute_at
                    ? new Date(o.execute_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : `${o.waypoint_lat?.toFixed(2)}°, ${o.waypoint_lon?.toFixed(2)}°`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onDeleteOrder(o.id)}
                title="Supprimer l'ordre"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
