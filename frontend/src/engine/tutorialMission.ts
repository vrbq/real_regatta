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
} from "./sailing";

export const TUTORIAL_RACE = {
  id: 99,
  slug: "tuto-marseille-ajaccio",
  name: "Tuto : Marseille → Ajaccio",
  description:
    "Votre première traversée guidée en Méditerranée avec un vent scénarisé pour apprendre les allures, les voiles et la stratégie vent fort / vent faible.",
  boat_class: "class40" as const,
  time_scale: 180,
  start: { lat: 43.18, lon: 5.38, heading: 125 },
  bounds: { min_lat: 41.2, max_lat: 43.8, min_lon: 4.8, max_lon: 9.4 },
  checkpoints: [
    {
      name: "Porte 1 — Large de Toulon",
      type: "gate",
      lat: 42.88,
      lon: 6.18,
      radius_nm: 10,
      line: [
        [6.18, 42.74],
        [6.18, 43.02],
      ],
    },
    {
      name: "Porte 2 — Couloir de Mistral",
      type: "gate",
      lat: 42.52,
      lon: 7.35,
      radius_nm: 12,
      line: [
        [7.35, 42.36],
        [7.35, 42.68],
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

function windToUV(tws: number, twd: number): [number, number] {
  const rad = (twd * Math.PI) / 180;
  return [-tws * Math.sin(rad), -tws * Math.cos(rad)];
}

/**
 * Deterministic pedagogical wind field between Marseille and Ajaccio:
 * 1. Departure Marseille (lon < 6.0): SE 130° @ 11 kt (Headwind! Teaches no-go zone & tacking)
 * 2. Mid-crossing North (lon 6.0..7.7, lat >= 42.35): NW Mistral 310° @ 24 kt (Strong reaching wind -> Gennaker!)
 * 3. Mid-crossing South (lon 6.0..7.7, lat < 42.35): Calm hole 280° @ 5.5 kt (Light wind -> Code 0, slower!)
 * 4. Approach Ajaccio (lon >= 7.7): WNW 295° @ 16 kt (Downwind broad reach -> Spi straight to finish!)
 */
export function computeTutorialWindAt(lat: number, lon: number): {
  tws: number;
  twd: number;
  u: number;
  v: number;
  zone: string;
} {
  const wMid = smoothstep(5.75, 6.25, lon);
  const wEnd = smoothstep(7.45, 7.95, lon);
  const wNorth = smoothstep(42.15, 42.65, lat);

  const [uDep, vDep] = windToUV(11.5, 130); // Headwind SE
  const [uMistral, vMistral] = windToUV(24.0, 310); // Strong NW Mistral
  const [uCalm, vCalm] = windToUV(5.5, 280); // Calm hole South
  const [uApp, vApp] = windToUV(16.5, 295); // Steady downwind WNW

  const uMid = uCalm * (1 - wNorth) + uMistral * wNorth;
  const vMid = vCalm * (1 - wNorth) + vMistral * wNorth;

  const u1 = uDep * (1 - wMid) + uMid * wMid;
  const v1 = vDep * (1 - wMid) + vMid * wMid;

  const u = u1 * (1 - wEnd) + uApp * wEnd;
  const v = v1 * (1 - wEnd) + vApp * wEnd;

  const tws = Math.hypot(u, v);
  const twd = tws < 1e-6 ? 0 : ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360;

  let zone = "Départ Marseille (vent de face)";
  if (wEnd > 0.5) zone = "Approche Ajaccio (vent portant)";
  else if (wMid > 0.5 && wNorth > 0.5) zone = "Couloir de Mistral (vent fort !)";
  else if (wMid > 0.5) zone = "Trou de vent Sud (molle)";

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
  title: string;
  explanation: string;
  objective: string;
  hint: string;
}

export const TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 0,
    title: "1. Sortir de la zone morte (vent de face)",
    explanation:
      "Vous partez de Marseille droit vers Ajaccio (125°), mais le vent souffle de face (130°) ! Un voilier ne peut pas avancer face au vent : votre vitesse est quasi nulle.",
    objective: "Tournez votre cap (boutons -10° / +10° ou cadran) pour ouvrir votre angle au vent (TWA ≥ 40°) et dépasser 5 nœuds.",
    hint: "Essayez un cap vers 80° (Nord-Est) ou 175° (Sud) dans le panneau Barre.",
  },
  {
    id: 1,
    title: "2. Changer de voile & comprendre la pénalité",
    explanation:
      "Chaque voile correspond à un angle et une force de vent (Jib/Light Jib au près, Code 0 en vent faible, Gennaker au travers, Spi au portant). Changer de voile coûte -30 % de vitesse pendant 5 min simulées.",
    objective: "Cliquez sur une voile (ex : Jib ou Light Jib) dans le panneau Barre pour tester le changement manuel, puis vous pourrez repasser en AUTO.",
    hint: "En bas du compas, appuyez sur l'un des 5 boutons de voile (Jib, L.Jib, Code 0, Genn., Spi).",
  },
  {
    id: 2,
    title: "3. Passer en mode Vent fixe (TWA)",
    explanation:
      "En mode Cap fixe (HDG), vous gardez une direction fixe. En mode Vent fixe (TWA), le bateau suit automatiquement les rotations du vent sans jamais retomber dans la zone morte.",
    objective: "Activez le mode « VENT FIXE (TWA) » en haut du compas (ou cliquez sur « VMG Près » dans l'onglet Polaire).",
    hint: "Cliquez sur le bouton jaune « VENT FIXE (TWA) » juste au-dessus du compas.",
  },
  {
    id: 3,
    title: "4. Profiter du vent fort (Couloir de Mistral)",
    explanation:
      "Regardez la carte : au Nord-Est, les particules vertes/jaunes montrent un fort Mistral (24 kt), alors qu'au Sud le vent est très faible (bleu, 5 kt). Mieux vaut faire un léger détour par le vent fort que de rester bloqué dans une molle !",
    objective: "Franchissez la Porte 1 (jaune) ou entrez dans le couloir de Mistral (vent ≥ 16 kt) en visant l'Est-Sud-Est (cap ~105°–120°).",
    hint: "Vous pouvez cliquer sur « +30 min » ou accélérer la vitesse (×360) pour voir votre bateau fendre le Mistral avec le Gennaker !",
  },
  {
    id: 4,
    title: "5. Vent fort vs Vent faible : filer vers la Corse",
    explanation:
      "Dans le Mistral fort au travers, le Gennaker vous propulse à plus de 16 nœuds ! Si vous dérivez au Sud dans la molle (< 10 kt), la vitesse chute et le Code 0 prend le relais.",
    objective: "Restez dans la veine de vent portant et franchissez la Porte 2 (Large de la Corse).",
    hint: "Gardez le cap vers la 2e ligne jaune (cap ~110°–120°). La ligne orange pointillée vous montre votre trajectoire prévue sur 24h.",
  },
  {
    id: 5,
    title: "6. Vent portant sous Spi jusqu'à Ajaccio !",
    explanation:
      "En approchant de la Corse, le vent passe derrière vous (vent portant 16 kt) : le Spinnaker (Spi) se gonfle pour le sprint final !",
    objective: "Visez la ligne d'arrivée verte devant Ajaccio et franchissez-la pour terminer la traversée !",
    hint: "Ajustez votre cap vers ~120°–130° pour couper la ligne verte d'Ajaccio.",
  },
];

export function createInitialTutorialBoat(): Boat {
  const { lat, lon, heading } = TUTORIAL_RACE.start;
  const wind = computeTutorialWindAt(lat, lon);
  const signedTwa = computeSignedTwa(heading, wind.twd);
  const absTwa = Math.abs(signedTwa);
  const bsp = polarSpeed(TUTORIAL_RACE.boat_class, absTwa, wind.tws);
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
    current_sail: bestSailFor(absTwa, wind.tws),
    sail_penalty_until: null,
    speed: Number(bsp.toFixed(2)),
    tws: wind.tws,
    twd: wind.twd,
    twa: Number(signedTwa.toFixed(1)),
    is_grounded: false,
    next_checkpoint_idx: 0,
    dtf_nm: computeDtfNm(lat, lon, TUTORIAL_RACE.checkpoints, 0),
    last_update: new Date().toISOString(),
    finish_time: null,
    rank: 1,
  };
}

export function stepTutorialBoat(boat: Boat, dtSimSeconds: number): Boat {
  if (boat.finish_time) return boat;

  const wind = computeTutorialWindAt(boat.lat, boat.lon);
  const heading =
    boat.mode === "TWA"
      ? headingFromTwa(wind.twd, boat.target_value)
      : normalizeAngle(boat.target_value);
  const signedTwa = computeSignedTwa(heading, wind.twd);
  const absTwa = Math.abs(signedTwa);

  const nowMs = Date.now();
  const sail =
    boat.sail_mode === "AUTO" ? bestSailFor(absTwa, wind.tws) : boat.current_sail;

  let penaltyUntilMs = boat.sail_penalty_until
    ? new Date(boat.sail_penalty_until).getTime()
    : 0;
  if (sail !== boat.current_sail) {
    // 15 real seconds in tutorial so player clearly sees the -30% penalty without waiting forever
    penaltyUntilMs = nowMs + 15_000;
  }

  let speed = polarSpeed(TUTORIAL_RACE.boat_class, absTwa, wind.tws);
  if (penaltyUntilMs > nowMs) {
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
        finishTime = new Date().toISOString();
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
    sail_penalty_until: penaltyUntilMs > nowMs ? new Date(penaltyUntilMs).toISOString() : null,
    speed: Number(speed.toFixed(2)),
    next_checkpoint_idx: nextIdx,
    dtf_nm: computeDtfNm(nextLat, nextLon, TUTORIAL_RACE.checkpoints, nextIdx),
    last_update: new Date().toISOString(),
    finish_time: finishTime,
  };
}
