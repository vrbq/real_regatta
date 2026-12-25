import React, { useState } from "react";
import { BookOpen, Compass, Sailboat, Wind, X } from "lucide-react";
import { SAIL_INFO } from "../engine/sailing";
import type { Boat } from "../types";

interface GlossaryModalProps {
  open: boolean;
  onClose: () => void;
}

const SAIL_ORDER: Boat["current_sail"][] = ["JIB", "LIGHT_JIB", "CODE_0", "GENNAKER", "SPI"];

type GlossaryTab = "sails" | "wind" | "nav";

export const GlossaryModal: React.FC<GlossaryModalProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<GlossaryTab>("sails");
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm md:p-6">
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-ocean-900 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white md:text-lg">
                Glossaire du navigateur hauturier
              </h2>
              <p className="text-[11px] text-slate-400">
                Tout comprendre simplement : voiles, vent et pilotage d&apos;un grand voilier
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le glossaire"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-ocean-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Category tabs */}
        <div className="grid shrink-0 grid-cols-3 gap-1.5 border-b border-slate-800 bg-ocean-950/60 px-4 py-2">
          {[
            { id: "sails" as const, label: "Les 5 Voiles", icon: <Sailboat className="h-4 w-4" /> },
            { id: "wind" as const, label: "Vent & Allures", icon: <Wind className="h-4 w-4" /> },
            { id: "nav" as const, label: "Pilotage & Termes", icon: <Compass className="h-4 w-4" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
                tab === t.id
                  ? "bg-cyan-500 text-ocean-950 shadow"
                  : "bg-ocean-900/70 text-slate-400 hover:text-white"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 text-xs text-slate-200 md:p-5">
          {tab === "sails" && (
            <div className="space-y-3">
              <p className="text-slate-300">
                Sur un grand voilier de traversée (Class40 ou IMOCA), chaque voile est taillée pour
                une <strong>direction du vent</strong> et une <strong>force du vent</strong> précises.
                Changer de voile prend du temps : votre bateau ralentit temporairement de{" "}
                <strong className="text-amber-300">-30 % pendant 5 minutes simulées</strong>.
              </p>
              <div className="space-y-2">
                {SAIL_ORDER.map((id) => {
                  const s = SAIL_INFO[id];
                  return (
                    <div
                      key={id}
                      className="rounded-xl border border-slate-800 bg-ocean-950/75 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">{s.name}</span>
                        <span className="rounded-lg bg-cyan-500/15 px-2 py-0.5 font-semibold text-cyan-300">
                          {s.idealAngle} • {s.idealWind}
                        </span>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-slate-300">{s.situation}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "wind" && (
            <div className="space-y-2.5">
              {[
                {
                  term: "TWS — Force du vent réel (en nœuds)",
                  desc: "Vitesse du vent sur l'eau. 1 nœud (kt) ≈ 1,85 km/h. En dessous de 8 kt c'est du vent faible (bleu), entre 16 et 24 kt c'est un bon vent soutenu (vert), au-delà de 24 kt c'est du vent fort (jaune/rouge).",
                },
                {
                  term: "TWD — Direction d'où vient le vent",
                  desc: "Indiquée en degrés : 0° = vent du Nord, 90° = vent d'Est, 180° = vent du Sud, 270° = vent d'Ouest.",
                },
                {
                  term: "TWA — Angle entre votre bateau et le vent",
                  desc: "C'est l'angle clé à la voile : 0° = vent pile de face (impossible d'avancer), 45° = vent de face en biais (Près), 90° = vent sur le côté (Travers), 140° = vent de 3/4 arrière (Portant), 180° = vent pile dans le dos.",
                },
                {
                  term: "Zone morte (0° à 35°)",
                  desc: "Un voilier ne peut pas avancer droit face au vent : ses voiles fasèyent. Pour aller vers l'origine du vent, il faut avancer en zigzag (tirer des bords) autour de 45°.",
                },
                {
                  term: "Molle / Pétole vs Couloir de vent fort",
                  desc: "Sur une traversée, la ligne droite n'est pas toujours la plus rapide : faire un détour pour attraper un couloir de vent soutenu (ex : Mistral) permet souvent d'arriver beaucoup plus tôt que de traverser une zone calme.",
                },
              ].map((item) => (
                <div
                  key={item.term}
                  className="rounded-xl border border-slate-800 bg-ocean-950/75 p-3.5"
                >
                  <div className="font-bold text-cyan-300">{item.term}</div>
                  <p className="mt-1 leading-relaxed text-slate-300">{item.desc}</p>
                </div>
              ))}
            </div>
          )}

          {tab === "nav" && (
            <div className="space-y-2.5">
              {[
                {
                  term: "Cap fixe (HDG)",
                  desc: "Vous choisissez une direction géographique fixe (0° = Nord, 90° = Est, 180° = Sud, 270° = Ouest). Utile pour viser une porte précise ou contourner une côte.",
                },
                {
                  term: "Vent fixe (TWA)",
                  desc: "Vous bloquez un angle fixe par rapport au vent (ex : +95° travers, ou un degré personnalisé). Si le vent tourne pendant la nuit, votre voilier tourne automatiquement avec lui.",
                },
                {
                  term: "BSP — Vitesse du bateau",
                  desc: "Votre vitesse réelle sur l'eau en nœuds (kt), calculée selon votre voilier (Class40 ou IMOCA), votre angle au vent, la force du vent et la voile hissée.",
                },
                {
                  term: "DTF — Distance restante (en milles nautiques)",
                  desc: "Distance qu'il vous reste à parcourir jusqu'à la ligne d'arrivée en passant par les portes restantes. 1 mille nautique (NM) = 1,852 km.",
                },
                {
                  term: "Polaire & VMG",
                  desc: "La polaire est la courbe de vitesse de votre bateau selon l'angle au vent. Le VMG (Près ou Portant) indique l'angle le plus efficace pour remonter contre le vent ou descendre avec le vent.",
                },
                {
                  term: "Ordres programmés (Heure / Waypoint)",
                  desc: "Permet de préparer un changement de cap à une heure précise ou en arrivant à un point sur la carte — pratique sur les grandes traversées en temps réel !",
                },
              ].map((item) => (
                <div
                  key={item.term}
                  className="rounded-xl border border-slate-800 bg-ocean-950/75 p-3.5"
                >
                  <div className="font-bold text-amber-300">{item.term}</div>
                  <p className="mt-1 leading-relaxed text-slate-300">{item.desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
