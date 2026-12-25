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
    "Votre première traversée guidée en Méditerranée avec 6 portes progressives et un vent scénarisé (jamais bloqué à 0 kt).",
  boat_class: "class40" as const,
  time_scale: 180,
  start: { lat: 43.20, lon: 5.36, heading: 122 },
  bounds: { min_lat: 41.2, max_lat: 43.8, min_lon: 4.8, max_lon: 9.4 },
  checkpoints: [
    {
      name: "Porte 1 — Sortie Marseille",
      type: "gate",
      lat: 43.06,
      lon: 5.76,
      radius_nm: 8,
      line: [
        [5.76, 42.93],
        [5.76, 43.19],
      ],
    },
    {
      name: "Porte 2 — Large de Toulon",
      type: "gate",
      lat: 42.90,
      lon: 6.22,
      radius_nm: 9,
      line: [
        [6.22, 42.76],
        [6.22, 43.04],
      ],
    },
    {
      name: "Porte 3 — Rotation du vent",
      type: "gate",
      lat: 42.72,
      lon: 6.75,
      radius_nm: 10,
      line: [
        [6.75, 42.57],
        [6.75, 42.87],
      ],
    },
    {
      name: "Porte 4 — Couloir de Mistral",
      type: "gate",
      lat: 42.52,
      lon: 7.36,
      radius_nm: 11,
      line: [
        [7.36, 42.36],
        [7.36, 42.68],
      ],
    },
    {
      name: "Porte 5 — Approche Corse",
      type: "gate",
      lat: 42.22,
      lon: 8.00,
      radius_nm: 11,
      line: [
        [8.00, 42.06],
        [8.00, 42.38],
      ],
    },
    {
      name: "Arrivée — Baie d'Ajaccio",
      type: "finish",
      lat: 41.90,
      lon: 8.62,
      radius_nm: 10,
      line: [
        [8.62, 41.76],
        [8.62, 42.04],
      ],
    },
  ] as Checkpoint[],
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Deterministic pedagogical wind field between Marseille and Ajaccio.
 * Interpolates direction clockwise (130° -> 215° -> 305° -> 295°) and speed directly
 * so opposing vectors NEVER cancel out to 0 kt (minimum guaranteed wind: 5.5 kt).
 */
export function computeTutorialWindAt(lat: number, lon: number): {
  tws: number;
  twd: number;
  u: number;
  v: number;
  zone: string;
} {
  // Progressive clockwise wind rotation along longitude from Marseille (5.3) to Ajaccio (8.6)
  const t1 = smoothstep(5.55, 6.35, lon); // 130° SE -> 215° SW
  const t2 = smoothstep(6.35, 7.15, lon); // 215° SW -> 305° NW (Mistral)
  const t3 = smoothstep(7.70, 8.35, lon); // 305° NW -> 292° WNW (Portant Ajaccio)
  const wNorth = smoothstep(42.10, 42.65, lat); // North = strong Mistral, South = light breeze

  let twd = lerp(130, 215, t1);
  twd = lerp(twd, 305, t2);
  twd = lerp(twd, 292, t3);
  twd = normalizeAngle(twd);

  const speedDep = 12.0;
  const speedMid = lerp(5.8, 24.0, wNorth); // Calm 5.8 kt South vs 24 kt Mistral North
  const speedEnd = 16.5;

  let tws = lerp(speedDep, 11.0, t1);
  tws = lerp(tws, speedMid, t2);
  tws = lerp(tws, speedEnd, t3);
  tws = Math.max(5.5, tws); // Never stalls at 0 kt!

  const rad = (twd * Math.PI) / 180;
  const u = -tws * Math.sin(rad);
  const v = -tws * Math.cos(rad);

  let zone = "Départ Marseille (vent de face 12 kt)";
  if (t3 > 0.5) zone = "Approche Ajaccio (vent portant 16 kt)";
  else if (t2 > 0.45 && wNorth > 0.5) zone = "Couloir de Mistral (vent fort 24 kt !)";
  else if (t2 > 0.45) zone = "Zone molle au Sud (vent faible 6 kt)";
  else if (t1 > 0.45) zone = "Large de Toulon (vent de travers 11 kt)";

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
  ny = 18
): WeatherGrid {
  const uRows: number[][] = [];
  const vRows: number[][] = [];
  for (let i = 0; i < ny; i++) {
    const lat = minLat + ((maxLat - minLat) * i) / (ny - 1);
    const uRow: number[] = [];
    const vRow: number[] = [];
    for (let j = 0; j < nx; j++) {
      const lon = minLon + ((maxLon - minLon) * j) / (nx - 1);
      const w = computeTutorialWindAt(lat, lon);
      uRow.push(w.u);
      vRow.push(w.v);
    }
    uRows.push(uRow);
    vRows.push(vRow);
  }
  return {
    source: "tutorial-mediterranean",
    offset_hours: 0,
    max_offset_hours: 24,
    timestamp: new Date().toISOString(),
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
      "Vous partez face au vent (130°) : impossible d'avancer tout droit ! Inclinez votre cap pour prendre le vent de biais (TWA ≥ 40°), puis tirez un bord vers la Porte 1.",
    objective: "Ouvrez votre cap (ex : ~85° puis ~175° ou ~105° dès que le vent tourne) et franchissez la Porte 1.",
    hint: "Utilisez -10° / +10° ou la roue du compas, et cliquez sur +30m ou ×360 pour accélérer.",
  },
  {
    id: 1,
    gateIndex: 1,
    title: "2. Voiles & confirmation → Porte 2",
    explanation:
      "Le vent passe de travers (11 kt). Dans le panneau Barre, cliquez sur une voile (ex : Code 0 ou Light Jib) pour comparer le gain/perte de vitesse et la pénalité (-30 %) AVANT de confirmer.",
    objective: "Testez un changement de voile (avec aperçu + confirmation), puis franchissez la Porte 2.",
    hint: "Cliquez sur « Code 0 » pour voir son impact sur la vitesse avant de valider, puis repassez en AUTO si vous voulez.",
  },
  {
    id: 2,
    gateIndex: 2,
    title: "3. Mode Vent fixe (TWA) → Porte 3",
    explanation:
      "Le vent tourne vers le Nord-Ouest ! En mode Vent fixe (TWA), vous choisissez un angle par rapport au vent (ex : -90° = travers) : si le vent tourne, le bateau suit tout seul.",
    objective: "Activez « VENT FIXE (TWA) », choisissez un angle (ex : Travers ou Portant) et franchissez la Porte 3.",
    hint: "En mode TWA, utilisez les boutons d'allures (Près / Travers / Portant) ou ajustez l'angle au vent.",
  },
  {
    id: 3,
    gateIndex: 3,
    title: "4. Vent fort vs Vent faible → Porte 4",
    explanation:
      "Regardez les particules : au Nord, le Mistral souffle fort (24 kt, vert/jaune → Gennaker à 18+ kt). Au Sud, une molle (6 kt, bleu → beaucoup plus lent).",
    objective: "Restez dans la veine de vent fort au Nord (Gennaker) et franchissez la Porte 4.",
    hint: "Mieux vaut rester dans les particules vertes/jaunes que couper par le bleu au Sud !",
  },
  {
    id: 4,
    gateIndex: 4,
    title: "5. Approche Corse sous Spi → Porte 5",
    explanation:
      "Le vent passe trois-quarts arrière (16 kt) : le Spinnaker (Spi) devient la voile reine pour filer vers la Corse !",
    objective: "Visez la Porte 5 au large de la Corse (cap ~115°–125°) et franchissez-la.",
    hint: "Observez la ligne orange pointillée (projection 12h) pour viser pile le milieu de la porte.",
  },
  {
    id: 5,
    gateIndex: 5,
    title: "6. Sprint final → Arrivée Ajaccio !",
    explanation:
      "Dernière ligne droite vers la Baie d'Ajaccio sous Spi ! Gardez un bon angle portant pour ne pas ralentir pile vent arrière (180°).",
    objective: "Franchissez la ligne d'arrivée verte devant Ajaccio pour terminer le tutoriel !",
    hint: "Coupez la ligne verte (cap ~125°) — bravo, vous savez naviguer !",
  },
];

export function createInitialTutorialBoat(simStartMs: number): Boat {
  const { lat, lon, heading } = TUTORIAL_RACE.start;
  const wind = computeTutorialWindAt(lat, lon);
  const signedTwa = computeSignedTwa(heading, wind.twd);
  const absTwa = Math.abs(signedTwa);
  const sail = bestSailFor(absTwa, wind.tws);
  const bsp = polarSpeed(TUTORIAL_RACE.boat_class, absTwa, wind.tws) * sailEfficiency(sail, absTwa, wind.tws);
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
    // 5 simulated minutes penalty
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
    if (distanceNm(nextLat, nextLon, cp.lat, cp.lon) <= cp.radius_nm) {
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
