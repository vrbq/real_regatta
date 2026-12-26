import type { Boat, Checkpoint, WeatherGrid } from "../types";
import {
  bestSailFor,
  computeDtfNm,
  computeSignedTwa,
  distanceNm,
  headingFromTwa,
  moveGeodesic,
  normalizeAngle,
  polarSpeed,
  sailEfficiency,
} from "./sailing";

export const TUTORIAL_RACE = {
  id: 99,
  slug: "tuto-marseille-ajaccio",
  name: "Tuto : Marseille → Ajaccio",
  description:
    "Votre première traversée guidée sur un grand voilier hauturier entre Marseille et Ajaccio (6 portes progressives, vent scénarisé).",
  boat_class: "class40" as const,
  time_scale: 90,
  start: { lat: 43.20, lon: 5.36, heading: 122 },
  bounds: { min_lat: 41.2, max_lat: 43.8, min_lon: 4.8, max_lon: 9.4 },
  checkpoints: [
    {
      name: "Porte 1 — Sortie Marseille",
      type: "gate",
      lat: 43.06,
      lon: 5.76,
      radius_nm: 3.5,
      line: [
        [5.76, 42.90],
        [5.76, 43.22],
      ],
    },
    {
      name: "Porte 2 — Large de Toulon",
      type: "gate",
      lat: 42.90,
      lon: 6.22,
      radius_nm: 3.5,
      line: [
        [6.22, 42.74],
        [6.22, 43.06],
      ],
    },
    {
      name: "Porte 3 — Rotation du vent",
      type: "gate",
      lat: 42.78,
      lon: 6.72,
      radius_nm: 3.5,
      line: [
        [6.72, 42.62],
        [6.72, 42.94],
      ],
    },
    {
      // Intentionally shifted NORTH into the 24 kt Mistral band so the player climbs North!
      name: "Porte 4 — Couloir de Mistral (Nord)",
      type: "gate",
      lat: 43.02,
      lon: 7.35,
      radius_nm: 4.0,
      line: [
        [7.35, 42.85],
        [7.35, 43.19],
      ],
    },
    {
      name: "Porte 5 — Descente vers la Corse",
      type: "gate",
      lat: 42.38,
      lon: 8.02,
      radius_nm: 4.0,
      line: [
        [8.02, 42.20],
        [8.02, 42.56],
      ],
    },
    {
      name: "Arrivée — Baie d'Ajaccio",
      type: "finish",
      lat: 41.90,
      lon: 8.62,
      radius_nm: 2.5,
      line: [
        [8.62, 41.74],
        [8.62, 42.06],
      ],
    },
  ] as Checkpoint[],
};

export interface TutorialScoreEntry {
  id: string;
  label: string;
  minutes: number;
  isPlayer: boolean;
  date?: string;
}

export const TUTORIAL_BENCHMARKS: TutorialScoreEntry[] = [
  { id: "bench-expert", label: "Navigation optimale (Référence Or)", minutes: 12 * 60 + 45, isPlayer: false },
  { id: "bench-good", label: "Bonne traversée moyenne (Argent)", minutes: 15 * 60, isPlayer: false },
  { id: "bench-beginner", label: "Première traversée tranquille (Bronze)", minutes: 18 * 60, isPlayer: false },
];

const SCORES_KEY = "offshore2d_tuto_scores_v1";

export function loadTutorialPlayerScores(): TutorialScoreEntry[] {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTutorialPlayerScore(minutes: number, label = "Votre traversée"): TutorialScoreEntry[] {
  const existing = loadTutorialPlayerScores();
  const entry: TutorialScoreEntry = {
    id: `run-${Date.now()}`,
    label,
    minutes,
    isPlayer: true,
    date: new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }),
  };
  const next = [...existing, entry].sort((a, b) => a.minutes - b.minutes).slice(0, 8);
  try {
    localStorage.setItem(SCORES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Deterministic pedagogical wind field between Marseille and Ajaccio.
 * Rotates clockwise (130° -> 215° -> 305° -> 292°) with guaranteed >= 5.5 kt minimum.
 * Strong Mistral (24 kt) sits clearly North around lat >= 42.75 (where Porte 4 is placed!).
 */
export function computeTutorialWindAt(
  lat: number,
  lon: number,
  offsetHours = 0
): {
  tws: number;
  twd: number;
  u: number;
  v: number;
  zone: string;
} {
  const h = Math.max(0, Math.min(120, offsetHours));
  const effLon = lon - h * 0.035;
  const t1 = smoothstep(5.55, 6.35, effLon);
  const t2 = smoothstep(6.35, 7.15, effLon);
  const t3 = smoothstep(7.80, 8.40, effLon);
  const wNorth = smoothstep(42.35, 42.90, lat);

  const diurnalShift = 10 * Math.sin((h / 24) * Math.PI * 2);
  let twd = lerp(130, 215, t1);
  twd = lerp(twd, 305, t2);
  twd = lerp(twd, 292, t3);
  twd = normalizeAngle(twd + diurnalShift);

  const speedDep = 12.0;
  const speedMid = lerp(5.8, 24.0 + Math.min(4, h * 0.12), wNorth);
  const speedEnd = 16.5;

  let tws = lerp(speedDep, 11.0, t1);
  tws = lerp(tws, speedMid, t2);
  tws = lerp(tws, speedEnd, t3);
  tws = Math.max(5.5, tws);

  const rad = (twd * Math.PI) / 180;
  const u = -tws * Math.sin(rad);
  const v = -tws * Math.cos(rad);

  let zone = "Départ Marseille (vent de face 12 kt)";
  if (t3 > 0.5) zone = "Approche Ajaccio (vent dans le dos 16 kt)";
  else if (t2 > 0.45 && wNorth > 0.5) zone = "Couloir de Mistral au Nord (vent fort 24 kt !)";
  else if (t2 > 0.45) zone = "Zone molle au Sud (vent faible 6 kt)";
  else if (t1 > 0.45) zone = "Large de Toulon (vent de côté 11 kt)";

  return {
    tws: Number(tws.toFixed(1)),
    twd: Number(twd.toFixed(1)),
    u: Number(u.toFixed(2)),
    v: Number(v.toFixed(2)),
    zone,
  };
}

export function getTutorialWindGrid(
  minLat: number,
  maxLat: number,
  minLon: number,
  maxLon: number,
  nx = 24,
  ny = 18,
  offsetHours = 0
): WeatherGrid {
  const uRows: number[][] = [];
  const vRows: number[][] = [];
  for (let i = 0; i < ny; i++) {
    const lat = minLat + ((maxLat - minLat) * i) / (ny - 1);
    const uRow: number[] = [];
    const vRow: number[] = [];
    for (let j = 0; j < nx; j++) {
      const lon = minLon + ((maxLon - minLon) * j) / (nx - 1);
      const w = computeTutorialWindAt(lat, lon, offsetHours);
      uRow.push(w.u);
      vRow.push(w.v);
    }
    uRows.push(uRow);
    vRows.push(vRow);
  }
  return {
    source: "tutorial-mediterranean",
    offset_hours: offsetHours,
    max_offset_hours: 120,
    timestamp: new Date(Date.now() + offsetHours * 3600_000).toISOString(),
    min_lat: minLat,
    max_lat: maxLat,
    min_lon: minLon,
    max_lon: maxLon,
    nx,
    ny,
    u: uRows,
    v: vRows,
  };
}

export interface TutorialStepDef {
  id: number;
  gateIndex: number;
  title: string;
  explanation: string;
  objective: string;
  hint: string;
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 0,
    gateIndex: 0,
    title: "1. Sortir de la zone morte → Porte 1",
    explanation:
      "Votre voilier pointe face au vent (130°) : impossible d'avancer tout droit ! Inclinez votre cap pour prendre le vent en biais, puis dirigez-vous vers la Porte 1 (marquée « 1 » en jaune).",
    objective: "Tournez votre cap (ex : ~85° ou ~175°) pour accélérer, puis franchissez la Porte 1.",
    hint: "En cas de vent de face, un voilier avance en biais à ~45° du vent.",
  },
  {
    id: 1,
    gateIndex: 1,
    title: "2. Comprendre et tester les voiles → Porte 2",
    explanation:
      "Le vent arrive maintenant de côté (11 kt). Chaque voile a un rôle précis : Foc/Foc léger pour le vent de face, Code 0 pour le vent faible de côté, Gennaker pour le vent fort de côté, et Spi pour le vent dans le dos.",
    objective: "Cliquez sur « Voir toutes les voiles » ou testez le Code 0 (aperçu + confirmation), puis franchissez la Porte 2.",
    hint: "Vous voyez toujours la nouvelle vitesse estimée et la pénalité (-30 % pendant 5 min) avant de confirmer.",
  },
  {
    id: 2,
    gateIndex: 2,
    title: "3. Suivre le vent en mode TWA → Porte 3",
    explanation:
      "Le vent tourne progressivement vers le Nord-Ouest. En mode Vent fixe (TWA), vous choisissez un angle par rapport au vent (ex : Travers 95° ou un angle personnalisé) : le bateau s'adapte tout seul quand le vent tourne.",
    objective: "Essayez le mode « VENT FIXE (TWA) » (avec boutons ou angle personnalisé) et franchissez la Porte 3.",
    hint: "Sur un long voyage transatlantique, le mode TWA évite de corriger son cap toutes les heures.",
  },
  {
    id: 3,
    gateIndex: 3,
    title: "4. Monter au Nord chercher le Mistral → Porte 4",
    explanation:
      "Regardez la carte : la Porte 4 est volontairement placée plus au Nord, au cœur du Mistral (particules vertes/jaunes à 24 kt) ! Au Sud, le vent est très mou (6 kt, bleu). Faire un détour par le vent fort fait gagner des heures !",
    objective: "Montez au Nord-Est (cap ~65°–75°) pour attraper le Mistral sous Gennaker et franchissez la Porte 4.",
    hint: "Sur un voilier de voyage, la route la plus courte n'est pas toujours la plus rapide : cherchez les couloirs de vent !",
  },
  {
    id: 4,
    gateIndex: 4,
    title: "5. Redescendre vers la Corse sous Spi → Porte 5",
    explanation:
      "Une fois la Porte 4 passée dans le vent fort, redescendez vers le Sud-Est en direction de la Corse : le vent passe dans votre dos et le Spinnaker (Spi) se gonfle pour vous porter confortablement.",
    objective: "Mettez le cap au Sud-Est (~135°–145°) pour franchir la Porte 5.",
    hint: "Utilisez la ligne orange pointillée pour aligner votre trajectoire sur la porte « 5 ».",
  },
  {
    id: 5,
    gateIndex: 5,
    title: "6. Dernière ligne droite → Arrivée Ajaccio !",
    explanation:
      "Vous arrivez devant la Baie d'Ajaccio avec un beau vent portant (16 kt) sous Spi ! Gardez un léger angle (~140°–150° par rapport au vent) pour rester fluide jusqu'à la ligne verte.",
    objective: "Franchissez la ligne d'arrivée verte (drapeau 🏁) pour voir votre temps et votre classement !",
    hint: "Regardez votre bateau couper la ligne verte devant Ajaccio.",
  },
];

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

function crossedCheckpoint(
  prevLat: number,
  prevLon: number,
  nextLat: number,
  nextLon: number,
  cp: Checkpoint
): boolean {
  if (cp.line && cp.line.length === 2) {
    const [[lx1, ly1], [lx2, ly2]] = cp.line;
    if (segmentsIntersect(prevLon, prevLat, nextLon, nextLat, lx1, ly1, lx2, ly2)) {
      return true;
    }
  }
  return distanceNm(nextLat, nextLon, cp.lat, cp.lon) <= cp.radius_nm;
}

export function createInitialTutorialBoat(simStartMs: number): Boat {
  const { lat, lon, heading } = TUTORIAL_RACE.start;
  const wind = computeTutorialWindAt(lat, lon);
  const signedTwa = computeSignedTwa(heading, wind.twd);
  const absTwa = Math.abs(signedTwa);
  const sail = bestSailFor(absTwa, wind.tws);
  const bsp =
    polarSpeed(TUTORIAL_RACE.boat_class, absTwa, wind.tws) *
    sailEfficiency(sail, absTwa, wind.tws);
  return {
    id: 999,
    user_id: 1,
    is_bot: false,
    race_id: TUTORIAL_RACE.id,
    name: "Votre Voilier (Tuto)",
    lat,
    lon,
    heading,
    mode: "HDG",
    target_value: heading,
    sail_mode: "AUTO",
    current_sail: sail,
    sail_penalty_until: null,
    speed: Number(bsp.toFixed(2)),
    tws: wind.tws,
    twd: wind.twd,
    twa: Number(signedTwa.toFixed(1)),
    is_grounded: false,
    next_checkpoint_idx: 0,
    dtf_nm: computeDtfNm(lat, lon, TUTORIAL_RACE.checkpoints, 0),
    last_update: new Date(simStartMs).toISOString(),
    finish_time: null,
    rank: 1,
  };
}

export function stepTutorialBoat(boat: Boat, dtSimSeconds: number, simTimeMs: number): Boat {
  if (boat.finish_time) return boat;

  const wind = computeTutorialWindAt(boat.lat, boat.lon);
  const heading =
    boat.mode === "TWA"
      ? headingFromTwa(wind.twd, boat.target_value)
      : normalizeAngle(boat.target_value);
  const signedTwa = computeSignedTwa(heading, wind.twd);
  const absTwa = Math.abs(signedTwa);

  const sail =
    boat.sail_mode === "AUTO" ? bestSailFor(absTwa, wind.tws) : boat.current_sail;

  let penaltyUntilMs = boat.sail_penalty_until
    ? new Date(boat.sail_penalty_until).getTime()
    : 0;
  if (sail !== boat.current_sail) {
    penaltyUntilMs = simTimeMs + 300_000;
  }

  let speed =
    polarSpeed(TUTORIAL_RACE.boat_class, absTwa, wind.tws) *
    sailEfficiency(sail, absTwa, wind.tws);
  if (penaltyUntilMs > simTimeMs) {
    speed *= 0.7;
  }

  const [nextLat, nextLon] = moveGeodesic(
    boat.lat,
    boat.lon,
    heading,
    speed * (dtSimSeconds / 3600)
  );

  let nextIdx = boat.next_checkpoint_idx;
  let finishTime = boat.finish_time;
  if (nextIdx < TUTORIAL_RACE.checkpoints.length) {
    const cp = TUTORIAL_RACE.checkpoints[nextIdx];
    if (crossedCheckpoint(boat.lat, boat.lon, nextLat, nextLon, cp)) {
      nextIdx += 1;
      if (nextIdx >= TUTORIAL_RACE.checkpoints.length) {
        finishTime = new Date(simTimeMs).toISOString();
      }
    }
  }

  return {
    ...boat,
    lat: Number(nextLat.toFixed(5)),
    lon: Number(nextLon.toFixed(5)),
    heading: Number(heading.toFixed(1)),
    twa: Number(signedTwa.toFixed(1)),
    tws: wind.tws,
    twd: wind.twd,
    current_sail: sail,
    sail_penalty_until: penaltyUntilMs > simTimeMs ? new Date(penaltyUntilMs).toISOString() : null,
    speed: Number(speed.toFixed(2)),
    next_checkpoint_idx: nextIdx,
    dtf_nm: computeDtfNm(nextLat, nextLon, TUTORIAL_RACE.checkpoints, nextIdx),
    last_update: new Date(simTimeMs).toISOString(),
    finish_time: finishTime,
  };
}
