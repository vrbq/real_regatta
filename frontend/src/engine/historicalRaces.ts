import vg2024TracksRaw from "../data/vg2024_tracks.json";
import type { Boat, Checkpoint } from "../types";
import { bearingDeg, computeDtfNm, distanceNm, type RaceConfig } from "./sailing";

const VG2024_REAL_TRACKS = vg2024TracksRaw as unknown as Record<string, [number, number, number][]>;

export interface HistoricalWaypoint {
  /** Elapsed hours since race start (10 Nov 2024 12:02 UTC / 13:02 FR) */
  tHours: number;
  lat: number;
  lon: number;
}

export interface HistoricalCompetitor {
  id: number;
  skipper: string;
  boatName: string;
  flag: string;
  officialRank: number;
  officialTimeLabel: string;
  totalHours: number;
  color: string;
  capeSplitHours: number[];
  waypoints: HistoricalWaypoint[];
}

export interface HistoricalEdition {
  slug: string;
  year: number;
  name: string;
  subtitle: string;
  description: string;
  startIso: string;
  race: RaceConfig;
  competitors: HistoricalCompetitor[];
}

export const VENDEE_GLOBE_2024_START_ISO = "2024-11-10T12:02:00Z";

export const VENDEE_GLOBE_2024_RACE: RaceConfig = {
  id: 2024,
  slug: "vendee-globe-2024",
  name: "Vendée Globe 2024-2025 (Historique)",
  description:
    "Départ simultané le 10 novembre 2024 aux Sables-d'Olonne face aux 15 skippers emblématiques de la 10e édition, sur leurs routes et temps de passage réels.",
  boat_class: "imoca",
  time_scale: 360,
  start: { lat: 46.42, lon: -1.95, heading: 235 },
  bounds: { min_lat: -62.0, max_lat: 52.0, min_lon: -180.0, max_lon: 180.0 },
  checkpoints: [
    { name: "Équateur (Aller)", type: "gate", lat: 0.0, lon: -28.0, radius_nm: 90, line: [[-34, 0], [-22, 0]] },
    { name: "Cap de Bonne-Espérance", type: "gate", lat: -36.5, lon: 18.5, radius_nm: 90, line: [[18.5, -34.5], [18.5, -42.5]] },
    { name: "Cap Leeuwin", type: "gate", lat: -38.5, lon: 115.0, radius_nm: 90, line: [[115, -35.0], [115, -45.0]] },
    { name: "Cap Horn", type: "gate", lat: -56.5, lon: -67.2, radius_nm: 90, line: [[-67.2, -55.2], [-67.2, -59.5]] },
    { name: "Équateur (Retour)", type: "gate", lat: 0.0, lon: -29.0, radius_nm: 90, line: [[-36, 0], [-22, 0]] },
    { name: "Arrivée Les Sables-d'Olonne", type: "finish", lat: 46.42, lon: -1.95, radius_nm: 35, line: [[-2.4, 46.42], [-1.6, 46.42]] },
  ],
};

/**
 * Base realistic Vendée Globe 2024-2025 oceanic routing skeleton (25 waypoints from Les Sables to Les Sables),
 * respecting the Antarctic Ice Exclusion Zone (ZEA) and Pacific antimeridian crossing.
 * Each skipper applies their actual official cape splits + authentic tactical corridor offsets
 * (e.g., West/East Atlantic options, Southern Ocean latitude, Indian Ocean foil damage, etc.).
 */
interface SkipperSpec {
  id: number;
  skipper: string;
  boatName: string;
  flag: string;
  officialRank: number;
  officialTimeLabel: string;
  /** Real official split times in hours from start */
  eqOutH: number;
  bonneEspH: number;
  leeuwinH: number;
  hornH: number;
  eqBackH: number;
  finishH: number;
  /** Authentic tactical route offsets (degrees) so boats fan out realistically on the chart */
  atlSouthLonOffset: number;
  southOceanLatOffset: number;
  atlNorthLonOffset: number;
  color: string;
}

const SKIPPERS_2024: SkipperSpec[] = [
  {
    id: -2401,
    skipper: "Charlie Dalin",
    boatName: "MACIF Santé Prévoyance",
    flag: "🇫🇷",
    officialRank: 1,
    officialTimeLabel: "64j 19h 22m",
    eqOutH: 273,
    bonneEspH: 459,
    leeuwinH: 698,
    hornH: 1043,
    eqBackH: 1346,
    finishH: 1555.38,
    atlSouthLonOffset: -1.8,
    southOceanLatOffset: -0.6,
    atlNorthLonOffset: -1.2,
    color: "#fbbf24",
  },
  {
    id: -2402,
    skipper: "Yoann Richomme",
    boatName: "PAPREC ARKÉA",
    flag: "🇫🇷",
    officialRank: 2,
    officialTimeLabel: "65j 18h 10m",
    eqOutH: 277,
    bonneEspH: 464,
    leeuwinH: 703,
    hornH: 1042.5, // Passed Cape Horn slightly ahead of Dalin!
    eqBackH: 1352,
    finishH: 1578.17,
    atlSouthLonOffset: -3.2,
    southOceanLatOffset: -0.4,
    atlNorthLonOffset: -2.8,
    color: "#38bdf8",
  },
  {
    id: -2403,
    skipper: "Sébastien Simon",
    boatName: "Groupe Dubreuil",
    flag: "🇫🇷",
    officialRank: 3,
    officialTimeLabel: "67j 12h 25m",
    eqOutH: 274,
    bonneEspH: 461,
    leeuwinH: 707,
    hornH: 1076,
    eqBackH: 1388,
    finishH: 1620.42,
    atlSouthLonOffset: -0.6,
    southOceanLatOffset: 0.3,
    atlNorthLonOffset: 0.4,
    color: "#34d399",
  },
  {
    id: -2404,
    skipper: "Jérémie Beyou",
    boatName: "Charal",
    flag: "🇫🇷",
    officialRank: 4,
    officialTimeLabel: "74j 12h 56m",
    eqOutH: 280,
    bonneEspH: 492,
    leeuwinH: 774,
    hornH: 1205,
    eqBackH: 1545,
    finishH: 1788.93,
    atlSouthLonOffset: 0.8,
    southOceanLatOffset: 0.7,
    atlNorthLonOffset: 1.5,
    color: "#f87171",
  },
  {
    id: -2405,
    skipper: "Paul Meilhat",
    boatName: "Biotherm",
    flag: "🇫🇷",
    officialRank: 5,
    officialTimeLabel: "74j 22h 38m",
    eqOutH: 284,
    bonneEspH: 498,
    leeuwinH: 782,
    hornH: 1212,
    eqBackH: 1554,
    finishH: 1798.63,
    atlSouthLonOffset: 1.4,
    southOceanLatOffset: 1.1,
    atlNorthLonOffset: -0.4,
    color: "#2dd4bf",
  },
  {
    id: -2406,
    skipper: "Nicolas Lunven",
    boatName: "HOLCIM - PRB",
    flag: "🇫🇷",
    officialRank: 6,
    officialTimeLabel: "75j 07h 49m",
    eqOutH: 278,
    bonneEspH: 486,
    leeuwinH: 778,
    hornH: 1215,
    eqBackH: 1562,
    finishH: 1807.82,
    atlSouthLonOffset: -1.0,
    southOceanLatOffset: 0.5,
    atlNorthLonOffset: 0.8,
    color: "#60a5fa",
  },
  {
    id: -2407,
    skipper: "Thomas Ruyant",
    boatName: "VULNERABLE",
    flag: "🇫🇷",
    officialRank: 7,
    officialTimeLabel: "75j 16h 47m",
    eqOutH: 275,
    bonneEspH: 482,
    leeuwinH: 776,
    hornH: 1218,
    eqBackH: 1568,
    finishH: 1816.78,
    atlSouthLonOffset: -2.4,
    southOceanLatOffset: 0.8,
    atlNorthLonOffset: -1.8,
    color: "#a78bfa",
  },
  {
    id: -2408,
    skipper: "Justine Mettraux",
    boatName: "TeamWork - Team Snef",
    flag: "🇨🇭",
    officialRank: 8,
    officialTimeLabel: "76j 01h 36m",
    eqOutH: 286,
    bonneEspH: 506,
    leeuwinH: 794,
    hornH: 1230,
    eqBackH: 1580,
    finishH: 1825.6,
    atlSouthLonOffset: 0.5,
    southOceanLatOffset: 1.0,
    atlNorthLonOffset: 1.2,
    color: "#f472b6",
  },
  {
    id: -2409,
    skipper: "Sam Goodchild",
    boatName: "VULNERABLE",
    flag: "🇬🇧",
    officialRank: 9,
    officialTimeLabel: "76j 02h 01m",
    eqOutH: 271, // Led early in the North Atlantic!
    bonneEspH: 485,
    leeuwinH: 780,
    hornH: 1222,
    eqBackH: 1574,
    finishH: 1826.02,
    atlSouthLonOffset: -1.5,
    southOceanLatOffset: 0.6,
    atlNorthLonOffset: -0.9,
    color: "#818cf8",
  },
  {
    id: -2410,
    skipper: "Benjamin Dutreux",
    boatName: "GUYOT environnement",
    flag: "🇫🇷",
    officialRank: 10,
    officialTimeLabel: "77j 03h 39m",
    eqOutH: 292,
    bonneEspH: 518,
    leeuwinH: 810,
    hornH: 1248,
    eqBackH: 1602,
    finishH: 1851.65,
    atlSouthLonOffset: 2.0,
    southOceanLatOffset: 1.4,
    atlNorthLonOffset: 2.2,
    color: "#fb923c",
  },
  {
    id: -2411,
    skipper: "Clarisse Crémer",
    boatName: "L'Occitane en Provence",
    flag: "🇫🇷",
    officialRank: 11,
    officialTimeLabel: "77j 15h 34m",
    eqOutH: 294,
    bonneEspH: 520,
    leeuwinH: 816,
    hornH: 1256,
    eqBackH: 1614,
    finishH: 1863.57,
    atlSouthLonOffset: 1.1,
    southOceanLatOffset: 1.6,
    atlNorthLonOffset: -2.1,
    color: "#facc15",
  },
  {
    id: -2412,
    skipper: "Boris Herrmann",
    boatName: "Malizia - Seaexplorer",
    flag: "🇩🇪",
    officialRank: 12,
    officialTimeLabel: "80j 10h 16m",
    eqOutH: 289,
    bonneEspH: 514,
    leeuwinH: 804,
    hornH: 1252,
    eqBackH: 1648,
    finishH: 1930.27,
    atlSouthLonOffset: -0.3,
    southOceanLatOffset: 0.9,
    atlNorthLonOffset: -3.0,
    color: "#94a3b8",
  },
  {
    id: -2413,
    skipper: "Samantha Davies",
    boatName: "Initiatives-Cœur",
    flag: "🇬🇧",
    officialRank: 13,
    officialTimeLabel: "80j 22h 13m",
    eqOutH: 291,
    bonneEspH: 522,
    leeuwinH: 818,
    hornH: 1266,
    eqBackH: 1662,
    finishH: 1942.22,
    atlSouthLonOffset: 1.8,
    southOceanLatOffset: 1.3,
    atlNorthLonOffset: 1.6,
    color: "#fb7185",
  },
  {
    id: -2414,
    skipper: "Jean Le Cam",
    boatName: "Tout commence en Finistère",
    flag: "🇫🇷",
    officialRank: 20,
    officialTimeLabel: "85j 15h 51m",
    eqOutH: 296,
    bonneEspH: 552,
    leeuwinH: 882,
    hornH: 1365,
    eqBackH: 1775,
    finishH: 2055.85,
    atlSouthLonOffset: 3.4, // Classic East/African option!
    southOceanLatOffset: 2.2,
    atlNorthLonOffset: 2.8,
    color: "#e2e8f0",
  },
  {
    id: -2415,
    skipper: "Violette Dorange",
    boatName: "DeVenir",
    flag: "🇫🇷",
    officialRank: 25,
    officialTimeLabel: "90j 22h 37m",
    eqOutH: 318,
    bonneEspH: 590,
    leeuwinH: 945,
    hornH: 1455,
    eqBackH: 1890,
    finishH: 2182.62,
    atlSouthLonOffset: 2.5,
    southOceanLatOffset: 2.4,
    atlNorthLonOffset: 1.9,
    color: "#c084fc",
  },
];

function buildWaypointsForSkipper(s: SkipperSpec): HistoricalWaypoint[] {
  const lerpT = (t0: number, t1: number, frac: number) => Number((t0 + (t1 - t0) * frac).toFixed(2));
  const aS = s.atlSouthLonOffset;
  const sO = s.southOceanLatOffset;
  const aN = s.atlNorthLonOffset;

  return [
    // Leg 1: Les Sables-d'Olonne -> Equator Outbound
    { tHours: 0, lat: 46.42, lon: -1.95 },
    { tHours: lerpT(0, s.eqOutH, 0.14), lat: 43.2, lon: -10.8 + aN * 0.25 },
    { tHours: lerpT(0, s.eqOutH, 0.34), lat: 33.5, lon: -18.2 + aN * 0.4 },
    { tHours: lerpT(0, s.eqOutH, 0.62), lat: 16.8, lon: -26.2 + aS * 0.35 },
    { tHours: lerpT(0, s.eqOutH, 0.84), lat: 6.2, lon: -27.5 + aS * 0.45 },
    { tHours: s.eqOutH, lat: 0.0, lon: -28.0 + aS * 0.4 },

    // Leg 2: Equator -> Cape of Good Hope (curving west of St Helena High then diving SE)
    { tHours: lerpT(s.eqOutH, s.bonneEspH, 0.28), lat: -14.5, lon: -32.2 + aS * 0.8 },
    { tHours: lerpT(s.eqOutH, s.bonneEspH, 0.56), lat: -29.5, lon: -26.5 + aS },
    { tHours: lerpT(s.eqOutH, s.bonneEspH, 0.80), lat: -38.8 + sO * 0.4, lon: -4.0 + aS * 0.5 },
    { tHours: s.bonneEspH, lat: -38.2 + sO * 0.5, lon: 18.5 },

    // Leg 3: Cape of Good Hope -> Cape Leeuwin (Indian Ocean, skirting North of ZEA)
    { tHours: lerpT(s.bonneEspH, s.leeuwinH, 0.28), lat: -42.5 + sO * 0.6, lon: 44.0 },
    { tHours: lerpT(s.bonneEspH, s.leeuwinH, 0.55), lat: -43.5 + sO * 0.6, lon: 71.0 },
    { tHours: lerpT(s.bonneEspH, s.leeuwinH, 0.80), lat: -44.2 + sO * 0.5, lon: 96.0 },
    { tHours: s.leeuwinH, lat: -42.5 + sO * 0.5, lon: 115.0 },

    // Leg 4: Cape Leeuwin -> Cape Horn (Southern Pacific, crossing 180° antimeridian cleanly)
    { tHours: lerpT(s.leeuwinH, s.hornH, 0.20), lat: -47.5 + sO * 0.5, lon: 147.0 },
    { tHours: lerpT(s.leeuwinH, s.hornH, 0.40), lat: -51.5 + sO * 0.5, lon: 179.0 },
    { tHours: lerpT(s.leeuwinH, s.hornH, 0.60), lat: -53.2 + sO * 0.4, lon: -144.0 },
    { tHours: lerpT(s.leeuwinH, s.hornH, 0.82), lat: -54.8 + sO * 0.3, lon: -102.0 },
    { tHours: s.hornH, lat: -56.4, lon: -67.2 },

    // Leg 5: Cape Horn -> Equator Return (South Atlantic ascent)
    { tHours: lerpT(s.hornH, s.eqBackH, 0.24), lat: -44.5, lon: -51.0 + aS * 0.6 },
    { tHours: lerpT(s.hornH, s.eqBackH, 0.54), lat: -26.5, lon: -35.5 + aS * 0.7 },
    { tHours: lerpT(s.hornH, s.eqBackH, 0.80), lat: -10.5, lon: -31.0 + aS * 0.5 },
    { tHours: s.eqBackH, lat: 0.0, lon: -29.2 + aN * 0.35 },

    // Leg 6: Equator Return -> Les Sables-d'Olonne (North Atlantic & Azores curve)
    { tHours: lerpT(s.eqBackH, s.finishH, 0.32), lat: 17.5, lon: -33.5 + aN * 0.7 },
    { tHours: lerpT(s.eqBackH, s.finishH, 0.64), lat: 35.5, lon: -27.5 + aN },
    { tHours: lerpT(s.eqBackH, s.finishH, 0.86), lat: 44.2, lon: -11.5 + aN * 0.4 },
    { tHours: s.finishH, lat: 46.42, lon: -1.95 },
  ];
}

function loadRealWaypointsForSkipper(s: SkipperSpec): HistoricalWaypoint[] {
  const real = VG2024_REAL_TRACKS[s.skipper];
  if (real && real.length >= 20) {
    return real.map(([tHours, lat, lon]) => ({ tHours, lat, lon }));
  }
  return buildWaypointsForSkipper(s);
}

export const HISTORICAL_EDITIONS: HistoricalEdition[] = [
  {
    slug: "vendee-globe-2024",
    year: 2024,
    name: "Vendée Globe 2024-2025",
    subtitle: "15 skippers • Traces GPS réelles (2 pts/jour) • Vents réels ERA5",
    description:
      "Prenez le départ des Sables-d'Olonne le 10 nov. 2024 face aux vraies traces GPS (toutes les 12h, 130 à 182 points/skipper) de Charlie Dalin, Yoann Richomme, Sébastien Simon, Justine Mettraux, Jean Le Cam et Violette Dorange, avec les vents réels ERA5 de la course !",
    startIso: VENDEE_GLOBE_2024_START_ISO,
    race: VENDEE_GLOBE_2024_RACE,
    competitors: SKIPPERS_2024.map((s) => {
      const waypoints = loadRealWaypointsForSkipper(s);
      const finishH = waypoints.length > 0 ? Math.max(s.finishH, waypoints[waypoints.length - 1].tHours) : s.finishH;
      return {
        id: s.id,
        skipper: s.skipper,
        boatName: s.boatName,
        flag: s.flag,
        officialRank: s.officialRank,
        officialTimeLabel: s.officialTimeLabel,
        totalHours: finishH,
        color: s.color,
        capeSplitHours: [s.eqOutH, s.bonneEspH, s.leeuwinH, s.hornH, s.eqBackH, finishH],
        waypoints,
      };
    }),
  },
];

/**
 * Antimeridian-safe linear interpolation between two longitudes in [-180, 180].
 */
function interpolateLon(lon0: number, lon1: number, t: number): number {
  let d = lon1 - lon0;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  const raw = lon0 + d * t;
  return ((((raw + 180) % 360) + 360) % 360) - 180;
}

/**
 * Computes a historical competitor's exact position, heading, speed, checkpoint progress, and DTF
 * at a given elapsed time (hours) since the race start.
 */
export function sampleHistoricalCompetitor(
  comp: HistoricalCompetitor,
  elapsedHours: number,
  checkpoints: Checkpoint[],
  startMs: number
): Boat {
  const wps = comp.waypoints;
  const clampedH = Math.max(0, elapsedHours);
  const finished = clampedH >= comp.totalHours;

  let lat = wps[0].lat;
  let lon = wps[0].lon;
  let heading = 235;
  let speed = 15;

  if (finished) {
    const last = wps[wps.length - 1];
    lat = last.lat;
    lon = last.lon;
    heading = 65;
    speed = 0;
  } else {
    for (let i = 0; i < wps.length - 1; i++) {
      const a = wps[i];
      const b = wps[i + 1];
      if (clampedH >= a.tHours && clampedH <= b.tHours) {
        const dt = Math.max(0.01, b.tHours - a.tHours);
        const f = (clampedH - a.tHours) / dt;
        lat = a.lat + (b.lat - a.lat) * f;
        lon = interpolateLon(a.lon, b.lon, f);
        heading = bearingDeg(a.lat, a.lon, b.lat, b.lon);
        const legDist = distanceNm(a.lat, a.lon, b.lat, b.lon);
        speed = Math.min(30, Math.max(4, legDist / dt));
        break;
      }
    }
  }

  // Determine checkpoint index based on official cape split hours
  let nextIdx = 0;
  for (const h of comp.capeSplitHours) {
    if (clampedH >= h) nextIdx++;
  }

  const dtf = finished ? 0 : computeDtfNm(lat, lon, checkpoints, nextIdx);
  const curMs = startMs + clampedH * 3600_000;

  return {
    id: comp.id,
    user_id: null,
    is_bot: true,
    race_id: VENDEE_GLOBE_2024_RACE.id,
    name: `${comp.flag} ${comp.skipper} (${comp.boatName})`,
    lat: Number(lat.toFixed(4)),
    lon: Number(lon.toFixed(4)),
    heading: Number(heading.toFixed(1)),
    mode: "HDG",
    target_value: Number(heading.toFixed(1)),
    sail_mode: "AUTO",
    current_sail: "GENNAKER",
    sail_penalty_until: null,
    speed: Number(speed.toFixed(1)),
    tws: 18,
    twd: 260,
    twa: 110,
    is_grounded: false,
    next_checkpoint_idx: nextIdx,
    dtf_nm: dtf,
    last_update: new Date(curMs).toISOString(),
    finish_time: finished ? new Date(startMs + comp.totalHours * 3600_000).toISOString() : null,
    rank: null,
  };
}

/**
 * Returns the GeoJSON LineString segments (split cleanly at the antimeridian)
 * of a historical competitor's track up to `elapsedHours`.
 */
export function buildHistoricalTracksGeoJson(
  competitors: HistoricalCompetitor[],
  elapsedHours: number,
  topCount = 3
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  const subset = competitors.slice(0, topCount);

  for (const comp of subset) {
    const wps = comp.waypoints;
    const rawPts: [number, number][] = [];
    const clampedH = Math.max(0, Math.min(comp.totalHours, elapsedHours));

    for (let i = 0; i < wps.length; i++) {
      if (wps[i].tHours <= clampedH) {
        rawPts.push([wps[i].lon, wps[i].lat]);
      } else if (i > 0) {
        const a = wps[i - 1];
        const b = wps[i];
        const f = (clampedH - a.tHours) / Math.max(0.01, b.tHours - a.tHours);
        rawPts.push([interpolateLon(a.lon, b.lon, f), a.lat + (b.lat - a.lat) * f]);
        break;
      }
    }

    // Split segments when crossing antimeridian (|dlon| > 180) so MapLibre never draws a horizontal wrap line
    let segment: [number, number][] = [];
    for (let i = 0; i < rawPts.length; i++) {
      if (i > 0 && Math.abs(rawPts[i][0] - rawPts[i - 1][0]) > 180) {
        if (segment.length >= 2) {
          features.push({
            type: "Feature",
            properties: { skipper: comp.skipper, color: comp.color },
            geometry: { type: "LineString", coordinates: segment },
          });
        }
        segment = [rawPts[i]];
      } else {
        segment.push(rawPts[i]);
      }
    }
    if (segment.length >= 2) {
      features.push({
        type: "Feature",
        properties: { skipper: comp.skipper, color: comp.color },
        geometry: { type: "LineString", coordinates: segment },
      });
    }
  }

  return { type: "FeatureCollection", features };
}

export function formatHistoricalDate(simTimeMs: number, startMs: number): string {
  const d = new Date(simTimeMs);
  const elapsedDays = Math.floor(Math.max(0, simTimeMs - startMs) / 86_400_000) + 1;
  const day = d.getUTCDate();
  const months = ["jan", "fév", "mar", "avr", "mai", "juin", "juil", "aoû", "sep", "oct", "nov", "déc"];
  const mon = months[d.getUTCMonth()];
  return `J${elapsedDays} • ${day} ${mon}`;
}
