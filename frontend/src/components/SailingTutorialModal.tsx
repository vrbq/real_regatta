import React, { useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Navigation,
  Sailboat,
  Wind,
  X,
} from "lucide-react";

interface SailingTutorialModalProps {
  open: boolean;
  onClose: () => void;
}

interface AllureInfo {
  label: string;
  range: string;
  sail: string;
  speedPct: number;
  color: string;
  tip: string;
}

function describeAllure(twa: number): AllureInfo {
  if (twa < 35) {
    return {
      label: "Face au vent (Zone morte)",
      range: "0° – 35°",
      sail: "Aucune voile efficace",
      speedPct: 10,
      color: "#fb7185",
      tip: "Un voilier ne peut pas avancer face au vent ! Virez vers ~45° (VMG Près) et avancez en zigzag.",
    };
  }
  if (twa < 65) {
    return {
      label: "Près (Remontée au vent)",
      range: "35° – 65°",
      sail: "Jib (Foc) ou Light Jib",
      speedPct: 58,
      color: "#34d399",
      tip: "Idéal pour remonter contre le vent. Utilisez le bouton « VMG Près » dans l'onglet Polaire pour l'angle optimal.",
    };
  }
  if (twa < 115) {
    return {
      label: "Travers / Bon plein",
      range: "65° – 115°",
      sail: "Code 0 (vent faible) ou Gennaker",
      speedPct: 95,
      color: "#22d3ee",
      tip: "C'est l'allure la plus rapide ! Le vent arrive par le côté et propulse le bateau à pleine vitesse.",
    };
  }
  if (twa < 155) {
    return {
      label: "Portant / Grand largue",
      range: "115° – 155°",
      sail: "Gennaker ou Spi (Spinnaker)",
      speedPct: 86,
      color: "#fbbf24",
      tip: "Le vent arrive de trois-quarts arrière : le bateau glisse vite vers l'aval. Idéal pour descendre au VMG Portant.",
    };
  }
  return {
    label: "Vent arrière",
    range: "155° – 180°",
    sail: "Spi (Spinnaker)",
    speedPct: 62,
    color: "#f59e0b",
    tip: "Aller pile vent arrière (180°) est souvent plus lent que de zigzaguer vers ~145° (VMG Portant).",
  };
}

const SAILS_GUIDE = [
  {
    code: "JIB",
    name: "Foc (Jib)",
    angle: "35° – 65° (Près)",
    wind: "Vent moyen à fort (> 12 kt)",
    badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    desc: "Voile d'avant robuste pour remonter contre le vent quand la brise est soutenue.",
  },
  {
    code: "LIGHT JIB",
    name: "Foc léger",
    angle: "35° – 65° (Près)",
    wind: "Vent faible (< 12 kt)",
    badge: "bg-sky-500/20 text-sky-300 border-sky-500/30",
    desc: "Plus légère que le Jib, elle garde de la puissance au près dans le petit temps.",
  },
  {
    code: "CODE 0",
    name: "Code 0",
    angle: "65° – 105° (Travers)",
    wind: "Vent faible (< 14 kt)",
    badge: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30",
    desc: "Grande voile plate très efficace avec le vent de travers quand il y a peu de vent.",
  },
  {
    code: "GENNAKER",
    name: "Gennaker",
    angle: "70° – 140° (Travers / Largue)",
    wind: "Vent moyen à fort (14 – 26 kt)",
    badge: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    desc: "La voile des pointes de vitesse ! Parfaite quand le vent souffle par le travers ou trois-quarts arrière.",
  },
  {
    code: "SPI",
    name: "Spinnaker (Spi)",
    angle: "110° – 180° (Portant)",
    wind: "Vent arrière / portant",
    badge: "bg-rose-500/20 text-rose-300 border-rose-500/30",
    desc: "Grand ballon gonflé devant le bateau pour capter un maximum de vent venant de l'arrière.",
  },
];

export const SailingTutorialModal: React.FC<SailingTutorialModalProps> = ({ open, onClose }) => {
  const [step, setStep] = useState(0);
  const [demoTwa, setDemoTwa] = useState(90);

  if (!open) return null;

  const totalSteps = 4;
  const allure = describeAllure(demoTwa);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm md:p-6">
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-ocean-900 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-4 py-3.5 md:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white md:text-lg">
                Guide du débutant — Comment naviguer ?
              </h2>
              <p className="text-[11px] text-slate-400">
                Étape {step + 1} sur {totalSteps}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le tutoriel"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-ocean-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Indicator Pills */}
        <div className="grid shrink-0 grid-cols-4 gap-1.5 border-b border-slate-800 bg-ocean-950/60 px-4 py-2">
          {[
            { label: "1. Vent & Carte", icon: <Wind className="h-3.5 w-3.5" /> },
            { label: "2. Allures (TWA)", icon: <Compass className="h-3.5 w-3.5" /> },
            { label: "3. Les Voiles", icon: <Sailboat className="h-3.5 w-3.5" /> },
            { label: "4. Piloter", icon: <Navigation className="h-3.5 w-3.5" /> },
          ].map((item, idx) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setStep(idx)}
              className={`flex min-h-[40px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition ${
                step === idx
                  ? "bg-cyan-500 text-ocean-950 shadow"
                  : "bg-ocean-900/70 text-slate-400 hover:text-white"
              }`}
            >
              {item.icon}
              <span className="hidden sm:inline">{item.label}</span>
              <span className="sm:hidden">{idx + 1}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 text-sm text-slate-200 md:p-6">
          {step === 0 && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-slate-300">
                Dans <strong>Offshore 2D</strong>, votre bateau avance uniquement grâce au{" "}
                <strong className="text-cyan-300">vent réel</strong>. Votre objectif : passer chaque{" "}
                <span className="text-amber-300 font-semibold">porte (pointillés jaunes)</span> dans
                l&apos;ordre jusqu&apos;à la{" "}
                <span className="text-emerald-300 font-semibold">ligne d&apos;arrivée (verte)</span>,
                sans toucher les côtes !
              </p>

              {/* Wind color legend */}
              <div className="rounded-xl border border-slate-800 bg-ocean-950/70 p-3.5">
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Lire les particules de vent sur la carte
                </div>
                <p className="mb-3 text-xs text-slate-400">
                  Les traits animés montrent dans quel sens souffle le vent. Leur couleur indique sa
                  force en nœuds (1 nœud ≈ 1,85 km/h) :
                </p>
                <div className="grid grid-cols-5 gap-1.5 text-center text-[10px] font-semibold">
                  <div className="rounded-lg bg-sky-400/20 py-2 text-sky-300">&lt; 8 kt<br />Calme</div>
                  <div className="rounded-lg bg-cyan-400/20 py-2 text-cyan-300">8–16 kt<br />Brise</div>
                  <div className="rounded-lg bg-emerald-400/20 py-2 text-emerald-300">16–24 kt<br />Rapide</div>
                  <div className="rounded-lg bg-amber-400/20 py-2 text-amber-300">24–32 kt<br />Fort</div>
                  <div className="rounded-lg bg-rose-400/20 py-2 text-rose-300">&gt; 32 kt<br />Tempête</div>
                </div>
              </div>

              {/* Abbreviations glossary */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-slate-800 bg-ocean-950/60 p-3">
                  <span className="font-mono font-bold text-white">HDG (Cap)</span>
                  <p className="mt-1 text-slate-400">
                    Direction vers laquelle pointe le bateau (0° = Nord, 90° = Est, 180° = Sud, 270° = Ouest).
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-ocean-950/60 p-3">
                  <span className="font-mono font-bold text-cyan-300">BSP (Vitesse)</span>
                  <p className="mt-1 text-slate-400">
                    Vitesse de votre bateau sur l&apos;eau en nœuds (kt).
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-ocean-950/60 p-3">
                  <span className="font-mono font-bold text-sky-300">TWS / TWD</span>
                  <p className="mt-1 text-slate-400">
                    Force du vent (TWS) et direction <em>d&apos;où vient</em> le vent (TWD).
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-ocean-950/60 p-3">
                  <span className="font-mono font-bold text-emerald-300">DTF (Restant)</span>
                  <p className="mt-1 text-slate-400">
                    Distance restante jusqu&apos;à l&apos;arrivée en milles nautiques (NM).
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                La règle d&apos;or de la voile : votre vitesse dépend de l&apos;
                <strong className="text-amber-300">angle entre votre bateau et le vent (TWA)</strong>.
                Déplacez le curseur ci-dessous pour voir comment le bateau réagit :
              </p>

              {/* Interactive SVG Allure Simulator */}
              <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-800 bg-ocean-950/75 p-4 sm:flex-row">
                <svg viewBox="0 0 180 180" className="h-44 w-44 shrink-0">
                  {/* No-go zone sector (-35 to +35 deg) */}
                  <path
                    d="M 90 90 L 50 32 A 70 70 0 0 1 130 32 Z"
                    fill="rgba(251, 113, 133, 0.22)"
                    stroke="rgba(251, 113, 133, 0.55)"
                    strokeWidth="1"
                  />
                  {/* Fast reaching zone */}
                  <path
                    d="M 90 90 L 152 60 A 70 70 0 0 1 152 122 Z"
                    fill="rgba(34, 211, 238, 0.14)"
                  />
                  <circle cx="90" cy="90" r="70" fill="none" stroke="#1e3a5f" strokeWidth="1.5" />

                  {/* Wind arrows coming from TOP */}
                  <g stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round">
                    <line x1="90" y1="8" x2="90" y2="30" />
                    <polygon points="90,34 85,25 95,25" fill="#38bdf8" stroke="none" />
                  </g>
                  <text x="90" y="172" textAnchor="middle" fill="#64748b" fontSize="9">
                    Vent venant du haut (0°)
                  </text>

                  {/* Rotated boat */}
                  <g transform={`rotate(${demoTwa} 90 90)`}>
                    <line x1="90" y1="90" x2="90" y2="28" stroke={allure.color} strokeWidth="2.5" strokeDasharray="3 2" />
                    <path
                      d="M 90 56 C 100 72 100 104 90 118 C 80 104 80 72 90 56 Z"
                      fill={allure.color}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                  </g>
                </svg>

                <div className="w-full space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase" style={{ color: allure.color }}>
                      {allure.label}
                    </span>
                    <span className="rounded bg-ocean-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                      TWA {demoTwa}°
                    </span>
                  </div>

                  {/* Speed bar */}
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-slate-400">
                      <span>Efficacité / Vitesse</span>
                      <span className="font-mono text-white">{allure.speedPct} %</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-ocean-900">
                      <div
                        className="h-full rounded-full transition-all duration-150"
                        style={{ width: `${allure.speedPct}%`, backgroundColor: allure.color }}
                      />
                    </div>
                  </div>

                  <div className="text-xs text-slate-300">
                    <span className="text-slate-400">Voile idéale : </span>
                    <strong className="text-cyan-300">{allure.sail}</strong>
                  </div>

                  <p className="rounded-lg bg-ocean-900/90 p-2.5 text-xs leading-relaxed text-slate-300">
                    {allure.tip}
                  </p>
                </div>
              </div>

              {/* Interactive slider + presets */}
              <div className="space-y-2">
                <input
                  type="range"
                  min={0}
                  max={180}
                  step={5}
                  value={demoTwa}
                  onChange={(e) => setDemoTwa(Number(e.target.value))}
                  className="h-2.5 w-full cursor-pointer accent-cyan-400"
                />
                <div className="grid grid-cols-5 gap-1">
                  {[
                    { label: "0° Mort", val: 10 },
                    { label: "45° Près", val: 45 },
                    { label: "95° Travers", val: 95 },
                    { label: "140° Portant", val: 140 },
                    { label: "180° Arrière", val: 180 },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => setDemoTwa(p.val)}
                      className={`min-h-[38px] rounded-lg text-[10px] font-bold transition ${
                        Math.abs(demoTwa - p.val) <= 10
                          ? "bg-cyan-500 text-ocean-950"
                          : "bg-ocean-950 text-slate-400 hover:text-white"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <strong>Conseil débutant :</strong> Laissez le bouton voile sur{" "}
                <span className="rounded bg-emerald-500/30 px-1.5 py-0.5 font-bold">AUTO</span> !
                Le bateau hissera toujours la voile optimale selon le vent. Attention : chaque
                changement de voile ralentit temporairement le bateau de <strong>-30 % pendant 5 min simulées</strong>.
              </div>

              <div className="space-y-2">
                {SAILS_GUIDE.map((s) => (
                  <div
                    key={s.code}
                    className="rounded-xl border border-slate-800 bg-ocean-950/65 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${s.badge}`}>
                          {s.code}
                        </span>
                        <span className="text-xs font-bold text-white">{s.name}</span>
                      </div>
                      <span className="text-[11px] font-medium text-cyan-300">
                        {s.angle} • {s.wind}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">{s.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-cyan-500/30 bg-ocean-950/70 p-3.5">
                  <div className="text-xs font-bold text-cyan-300">CAP FIXE (HDG)</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Le bateau garde une <strong>direction géographique constante</strong> (ex : 270° = Ouest),
                    même si le vent tourne. Idéal pour viser directement une porte ou contourner une île.
                  </p>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-ocean-950/70 p-3.5">
                  <div className="text-xs font-bold text-amber-300">VENT FIXE (TWA)</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    Le bateau garde un <strong>angle constant par rapport au vent</strong> (ex : +45°).
                    Si le vent tourne, le bateau suit automatiquement sans jamais tomber dans la zone morte !
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-800 bg-ocean-950/70 p-3.5 text-xs text-slate-300">
                <div className="font-bold text-white">Vos 3 outils tactiques :</div>
                <ul className="list-disc space-y-1.5 pl-4">
                  <li>
                    <strong className="text-amber-300">Ligne pointillée orange (Projection 24h)</strong> :
                    elle montre où sera votre bateau dans les 24 prochaines heures en tenant compte des
                    prévisions météo et de vos ordres.
                  </li>
                  <li>
                    <strong className="text-emerald-300">Onglet Polaire (VMG Près / Portant)</strong> :
                    cliquez dessus pour régler en 1 clic l&apos;angle le plus rentable face au vent ou dos au vent.
                  </li>
                  <li>
                    <strong className="text-cyan-300">Onglet Ordres &amp; Slider Météo (T+0h → T+120h)</strong> :
                    faites glisser la barre météo en bas pour voir le vent futur et programmez un changement
                    de cap à une heure précise ou à un Waypoint sur la carte.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer navigation */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-ocean-950/70 px-4 py-3 md:px-6">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-700 px-3.5 text-xs font-semibold text-slate-300 transition hover:bg-ocean-800 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" /> Précédent
          </button>

          {step < totalSteps - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
              className="flex min-h-[44px] items-center gap-1 rounded-xl bg-cyan-500 px-4 text-xs font-bold text-ocean-950 transition hover:bg-cyan-400"
            >
              Suivant <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-ocean-950 transition hover:bg-emerald-400"
            >
              C&apos;est compris, je navigue !
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
