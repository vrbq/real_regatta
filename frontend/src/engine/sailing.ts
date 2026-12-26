import type { Boat, Checkpoint, PolarData, ProjectionPoint, ScheduledOrder } from "../types";

export interface RaceConfig {
  id: number;
  slug: string;
  name: string;
  description: string;
  boat_class: "imoca" | "class40";
  time_scale: number;
  start: { lat: number; lon: number; heading: number };
  bounds: { min_lat: number; max_lat: number; min_lon: number; max_lon: number };
  checkpoints: Checkpoint[];
}

export const RACES: RaceConfig[] = [
  {
    id: 1,
    slug: "sprint-manche-bretagne",
    name: "Sprint Manche / Bretagne",
    description:
      "Course côtière rapide en Class40 autour de la pointe Bretagne et de la Manche (accélérée ×60 : 1h simulée / min).",
    boat_class: "class40",
    time_scale: 60,
    start: { lat: 48.75, lon: -3.95, heading: 265 },
    bounds: { min_lat: 46.5, max_lat: 51.5, min_lon: -8.0, max_lon: -0.5 },
    checkpoints: [
      {
        name: "Porte Ouessant Ouest",
        type: "gate",
        lat: 48.55,
        lon: -5.55,
        radius_nm: 8,
        line: [[-5.75, 48.55], [-5.35, 48.55]],
      },
      {
        name: "Bouée Mer Celtique",
        type: "gate",
        lat: 50.25,
        lon: -6.6,
        radius_nm: 10,
        line: [[-6.85, 50.25], [-6.35, 50.25]],
      },
      {
        name: "Arrivée Manche Ouest",
        type: "finish",
        lat: 49.8,
        lon: -3.4,
        radius_nm: 8,
        line: [[-3.4, 49.65], [-3.4, 49.95]],
      },
    ],
  },
  {
    id: 2,
    slug: "transat-atlantique",
    name: "Transat Atlantique",
    description:
      "Traversée de l'Atlantique Nord en IMOCA 60 depuis le Golfe de Gascogne jusqu'aux Antilles via les Açores (×10).",
    boat_class: "imoca",
    time_scale: 10,
    start: { lat: 47.2, lon: -5.2, heading: 240 },
    bounds: { min_lat: 12.0, max_lat: 50.0, min_lon: -65.0, max_lon: -2.0 },
    checkpoints: [
      {
        name: "Porte Cap Finisterre Ouest",
        type: "gate",
        lat: 43.2,
        lon: -11.5,
        radius_nm: 25,
        line: [[-12.2, 43.2], [-10.8, 43.2]],
      },
      {
        name: "Porte Açores Sud",
        type: "gate",
        lat: 36.2,
        lon: -26.5,
        radius_nm: 30,
        line: [[-26.5, 35.4], [-26.5, 37.0]],
      },
      {
        name: "Arrivée Guadeloupe",
        type: "finish",
        lat: 16.25,
        lon: -60.8,
        radius_nm: 25,
        line: [[-60.8, 15.7], [-60.8, 16.8]],
      },
    ],
  },
  {
    id: 3,
    slug: "tour-du-monde",
    name: "Tour du Monde (Vendée)",
    description:
      "Tour du monde en solitaire en IMOCA 60 par les trois grands caps : Bonne-Espérance, Leeuwin et Horn (temps réel ×1).",
    boat_class: "imoca",
    time_scale: 1,
    start: { lat: 46.2, lon: -3.2, heading: 225 },
    bounds: { min_lat: -62.0, max_lat: 52.0, min_lon: -180.0, max_lon: 180.0 },
    checkpoints: [
      { name: "Équateur Atlantique", type: "gate", lat: 0.0, lon: -28.0, radius_nm: 60, line: [[-32, 0], [-24, 0]] },
      { name: "Cap de Bonne-Espérance", type: "gate", lat: -36.5, lon: 18.5, radius_nm: 60, line: [[18.5, -35], [18.5, -39]] },
      { name: "Cap Leeuwin", type: "gate", lat: -37.5, lon: 115.0, radius_nm: 60, line: [[115, -35.5], [115, -40]] },
      { name: "Cap Horn", type: "gate", lat: -56.5, lon: -67.2, radius_nm: 60, line: [[-67.2, -55.5], [-67.2, -58.5]] },
      { name: "Arrivée Les Sables-d'Olonne", type: "finish", lat: 46.2, lon: -3.2, radius_nm: 25, line: [[-3.6, 46.2], [-2.8, 46.2]] },
    ],
  },
];

// Polars (TWA rows x TWS cols)
const TWS_COLS = [0, 4, 6, 8, 10, 12, 14, 16, 20, 25, 30, 35, 40];
const TWA_ROWS = [0, 20, 30, 35, 40, 45, 52, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180];

const IMOCA_SPEEDS: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0.5, 0.8, 1.1, 1.4, 1.6, 1.8, 1.9, 2.0, 2.0, 1.8, 1.5, 1.2],
  [0, 2.2, 3.6, 5.0, 6.2, 7.1, 7.8, 8.3, 8.8, 8.9, 8.5, 7.8, 7.0],
  [0, 3.4, 5.4, 7.3, 8.8, 9.9, 10.7, 11.3, 11.9, 12.1, 11.8, 11.0, 10.0],
  [0, 4.2, 6.4, 8.4, 9.9, 11.0, 11.9, 12.6, 13.4, 13.8, 13.5, 12.8, 11.8],
  [0, 4.8, 7.2, 9.3, 10.8, 12.0, 12.9, 13.7, 14.6, 15.1, 14.9, 14.2, 13.2],
  [0, 5.4, 8.0, 10.2, 11.9, 13.3, 14.5, 15.6, 17.0, 17.8, 17.6, 16.9, 15.8],
  [0, 5.9, 8.8, 11.2, 13.2, 14.9, 16.5, 18.1, 20.2, 21.4, 21.2, 20.2, 18.8],
  [0, 6.3, 9.4, 12.1, 14.4, 16.5, 18.6, 20.6, 23.2, 24.8, 24.5, 23.2, 21.5],
  [0, 6.6, 9.8, 12.8, 15.4, 17.9, 20.3, 22.6, 25.5, 27.4, 27.0, 25.4, 23.5],
  [0, 6.7, 10.1, 13.3, 16.2, 19.0, 21.6, 24.0, 27.2, 29.2, 28.8, 27.0, 24.8],
  [0, 6.6, 10.0, 13.4, 16.5, 19.4, 22.1, 24.6, 28.0, 30.1, 29.6, 27.8, 25.5],
  [0, 6.4, 9.8, 13.1, 16.3, 19.2, 21.9, 24.4, 27.9, 30.2, 29.8, 28.0, 25.8],
  [0, 6.0, 9.3, 12.6, 15.7, 18.5, 21.1, 23.6, 27.2, 29.6, 29.4, 27.8, 25.6],
  [0, 5.5, 8.6, 11.8, 14.8, 17.4, 19.9, 22.3, 25.8, 28.4, 28.4, 27.0, 25.0],
  [0, 4.9, 7.8, 10.8, 13.6, 16.1, 18.4, 20.7, 24.0, 26.6, 26.9, 25.8, 24.0],
  [0, 4.2, 6.8, 9.5, 12.1, 14.4, 16.5, 18.6, 21.8, 24.4, 24.8, 23.9, 22.4],
  [0, 3.5, 5.7, 8.1, 10.4, 12.5, 14.4, 16.3, 19.2, 21.6, 22.2, 21.5, 20.2],
  [0, 2.9, 4.8, 6.9, 9.0, 10.8, 12.6, 14.3, 17.0, 19.3, 19.9, 19.4, 18.3],
  [0, 2.6, 4.3, 6.2, 8.2, 9.9, 11.6, 13.2, 15.8, 18.0, 18.6, 18.2, 17.2],
];

const CLASS40_SPEEDS: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0.4, 0.6, 0.8, 1.0, 1.2, 1.3, 1.4, 1.5, 1.4, 1.3, 1.1, 0.9],
  [0, 1.8, 2.9, 3.9, 4.7, 5.3, 5.8, 6.1, 6.4, 6.4, 6.1, 5.6, 5.0],
  [0, 2.8, 4.3, 5.7, 6.8, 7.6, 8.1, 8.5, 8.8, 8.9, 8.6, 8.1, 7.4],
  [0, 3.4, 5.1, 6.6, 7.7, 8.5, 9.1, 9.5, 9.9, 10.0, 9.7, 9.2, 8.5],
  [0, 3.9, 5.7, 7.3, 8.4, 9.2, 9.8, 10.2, 10.7, 10.9, 10.6, 10.1, 9.4],
  [0, 4.4, 6.3, 7.9, 9.1, 10.0, 10.6, 11.1, 11.7, 12.0, 11.8, 11.2, 10.5],
  [0, 4.8, 6.8, 8.5, 9.8, 10.8, 11.5, 12.2, 13.0, 13.5, 13.3, 12.7, 11.9],
  [0, 5.1, 7.2, 9.0, 10.4, 11.6, 12.5, 13.4, 14.5, 15.2, 15.0, 14.3, 13.4],
  [0, 5.3, 7.5, 9.4, 10.9, 12.2, 13.4, 14.4, 15.8, 16.7, 16.5, 15.7, 14.7],
  [0, 5.4, 7.6, 9.6, 11.3, 12.7, 14.0, 15.2, 16.8, 17.9, 17.8, 16.9, 15.8],
  [0, 5.3, 7.5, 9.6, 11.4, 13.0, 14.4, 15.7, 17.5, 18.8, 18.8, 17.9, 16.7],
  [0, 5.1, 7.3, 9.4, 11.3, 12.9, 14.4, 15.8, 17.8, 19.3, 19.4, 18.5, 17.3],
  [0, 4.8, 6.9, 9.0, 10.9, 12.5, 14.0, 15.5, 17.6, 19.2, 19.4, 18.6, 17.4],
  [0, 4.4, 6.4, 8.4, 10.2, 11.8, 13.3, 14.8, 16.9, 18.6, 18.9, 18.2, 17.1],
  [0, 3.9, 5.8, 7.7, 9.4, 11.0, 12.4, 13.8, 15.9, 17.6, 18.0, 17.4, 16.4],
  [0, 3.4, 5.1, 6.8, 8.4, 9.9, 11.3, 12.6, 14.6, 16.2, 16.7, 16.2, 15.3],
  [0, 2.9, 4.3, 5.9, 7.3, 8.7, 10.0, 11.2, 13.0, 14.6, 15.1, 14.7, 13.9],
  [0, 2.4, 3.7, 5.1, 6.4, 7.6, 8.8, 9.9, 11.6, 13.1, 13.6, 13.3, 12.6],
  [0, 2.2, 3.4, 4.7, 5.9, 7.1, 8.2, 9.2, 10.9, 12.3, 12.8, 12.5, 11.9],
];

export const WEATHER_SYSTEMS = [
  { lat0: 49.5, lon0: -14.0, radius: 12.0, strength: 16.0, drift: 0.28, sign: 1.0 },
  { lat0: 33.0, lon0: -32.0, radius: 16.0, strength: 12.0, drift: 0.1, sign: -1.0 },
  { lat0: 45.0, lon0: -52.0, radius: 14.0, strength: 15.0, drift: 0.32, sign: 1.0 },
  { lat0: -48.0, lon0: 20.0, radius: 18.0, strength: 20.0, drift: 0.35, sign: -1.0 },
  { lat0: -45.0, lon0: -90.0, radius: 18.0, strength: 18.0, drift: 0.35, sign: -1.0 },
];

export function computeWindAt(lat: number, lon: number, offsetHours = 0): { tws: number; twd: number; u: number; v: number } {
  const h = Math.max(0, Math.min(120, offsetHours));
  const absLat = Math.abs(lat);
  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180;

  let u =
    15.0 * Math.exp(-Math.pow((absLat - 48.0) / 14.0, 2)) -
    14.0 * Math.exp(-Math.pow((absLat - 15.0) / 12.0, 2)) +
    3.5 * Math.sin(lonRad * 2.0 + h * 0.03) * Math.cos(latRad);
  let v =
    -4.0 * Math.sin(latRad * 2.0) * Math.exp(-Math.pow((absLat - 16.0) / 15.0, 2)) +
    4.5 * Math.cos(lonRad * 3.0 - h * 0.04) * Math.sin(latRad);

  for (const s of WEATHER_SYSTEMS) {
    const curLon = ((((s.lon0 + s.drift * h + 180) % 360) + 360) % 360) - 180;
    const dlat = lat - s.lat0;
    const dlon = ((((lon - curLon + 180) % 360) + 360) % 360) - 180;
    const cosLat = Math.cos((s.lat0 * Math.PI) / 180);
    const dist2 = dlat * dlat + Math.pow(dlon * cosLat, 2);
    const weight = Math.exp(-dist2 / (2 * s.radius * s.radius));
    const r = Math.sqrt(dist2) + 1e-3;
    const ramp = Math.min(r / (s.radius * 0.4), 1);
    u += -s.sign * s.strength * (dlat / r) * weight * ramp;
    v += s.sign * s.strength * ((dlon * cosLat) / r) * weight * ramp;
  }

  const speed = Math.hypot(u, v);
  if (speed > 42) {
    u *= 42 / speed;
    v *= 42 / speed;
  }
  const tws = Math.hypot(u, v);
  const twd = tws < 1e-6 ? 0 : ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360;
  return { tws: Number(tws.toFixed(2)), twd: Number(twd.toFixed(1)), u, v };
}

export function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function computeSignedTwa(headingDeg: number, twdDeg: number): number {
  return ((twdDeg - headingDeg + 540) % 360) - 180;
}

export function headingFromTwa(twdDeg: number, signedTwaDeg: number): number {
  return normalizeAngle(twdDeg - signedTwaDeg);
}

export function polarSpeed(boatClass: string, absTwa: number, twsKt: number): number {
  const table = boatClass === "class40" ? CLASS40_SPEEDS : IMOCA_SPEEDS;
  const twa = Math.max(0, Math.min(180, Math.abs(absTwa)));
  const tws = Math.max(0, Math.min(40, twsKt));
  if (tws <= 0.1) return 0;

  let i0 = 0;
  let i1 = TWA_ROWS.length - 1;
  for (let i = 0; i < TWA_ROWS.length - 1; i++) {
    if (twa >= TWA_ROWS[i] && twa <= TWA_ROWS[i + 1]) {
      i0 = i;
      i1 = i + 1;
      break;
    }
  }
  let j0 = 0;
  let j1 = TWS_COLS.length - 1;
  for (let j = 0; j < TWS_COLS.length - 1; j++) {
    if (tws >= TWS_COLS[j] && tws <= TWS_COLS[j + 1]) {
      j0 = j;
      j1 = j + 1;
      break;
    }
  }
  const fy = i1 === i0 ? 0 : (twa - TWA_ROWS[i0]) / (TWA_ROWS[i1] - TWA_ROWS[i0]);
  const fx = j1 === j0 ? 0 : (tws - TWS_COLS[j0]) / (TWS_COLS[j1] - TWS_COLS[j0]);
  const q00 = table[i0][j0];
  const q01 = table[i0][j1];
  const q10 = table[i1][j0];
  const q11 = table[i1][j1];
  const base = (q00 + (q01 - q00) * fx) * (1 - fy) + (q10 + (q11 - q10) * fx) * fy;
  if (twa < 32) {
    return Math.max(0, base * 0.25 * Math.pow(twa / 32, 2));
  }
  return Math.max(0, base);
}

export function computePolarData(boatClass: string, tws: number, currentTwa: number, currentSpeed: number): PolarData {
  const safeTws = Math.max(4, tws || 12);
  const curve = [];
  for (let a = 0; a <= 180; a += 5) {
    curve.push({ twa: a, bsp: Number(polarSpeed(boatClass, a, safeTws).toFixed(2)) });
  }
  let up = { twa: 45, bsp: 0, vmg: -1 };
  for (let a = 25; a < 90; a++) {
    const bsp = polarSpeed(boatClass, a, safeTws);
    const vmg = bsp * Math.cos((a * Math.PI) / 180);
    if (vmg > up.vmg) up = { twa: a, bsp: Number(bsp.toFixed(2)), vmg: Number(vmg.toFixed(2)) };
  }
  let dn = { twa: 145, bsp: 0, vmg: -1 };
  for (let a = 95; a <= 180; a++) {
    const bsp = polarSpeed(boatClass, a, safeTws);
    const vmg = -bsp * Math.cos((a * Math.PI) / 180);
    if (vmg > dn.vmg) dn = { twa: a, bsp: Number(bsp.toFixed(2)), vmg: Number(vmg.toFixed(2)) };
  }
  return {
    boat_class: boatClass,
    tws: Number(safeTws.toFixed(1)),
    current_twa: Number(currentTwa.toFixed(1)),
    current_speed: Number(currentSpeed.toFixed(2)),
    curve,
    vmg_upwind: up,
    vmg_downwind: dn,
  };
}

export function bestSailFor(absTwa: number, tws: number): Boat["current_sail"] {
  if (absTwa <= 62) return tws < 12 ? "LIGHT_JIB" : "JIB";
  if (absTwa <= 105) {
    if (tws < 14) return "CODE_0";
    return tws > 26 ? "JIB" : "GENNAKER";
  }
  if (absTwa <= 140) return tws >= 20 ? "GENNAKER" : "SPI";
  return "SPI";
}

export interface SailInfo {
  id: Boat["current_sail"];
  shortLabel: string;
  name: string;
  idealAngle: string;
  idealWind: string;
  situation: string;
}

export const SAIL_INFO: Record<Boat["current_sail"], SailInfo> = {
  JIB: {
    id: "JIB",
    shortLabel: "Jib",
    name: "Foc (Jib)",
    idealAngle: "Vent de face (35°–65°)",
    idealWind: "Vent moyen à fort (> 12 kt)",
    situation:
      "Petite voile solide à l'avant : quand le vent souffle fort de face, elle encaisse sans freiner votre voilier.",
  },
  LIGHT_JIB: {
    id: "LIGHT_JIB",
    shortLabel: "L.Jib",
    name: "Foc léger",
    idealAngle: "Vent de face (35°–65°)",
    idealWind: "Vent faible (< 12 kt)",
    situation:
      "Même forme que le Foc mais en tissu très léger : indispensable pour continuer d'avancer face au vent quand il y a peu d'air.",
  },
  CODE_0: {
    id: "CODE_0",
    shortLabel: "Code 0",
    name: "Code 0",
    idealAngle: "Vent de côté (65°–105°)",
    idealWind: "Vent faible (< 14 kt)",
    situation:
      "Grande voile plate qui capte le moindre souffle sur le côté : votre meilleur allié pour sortir des zones calmes.",
  },
  GENNAKER: {
    id: "GENNAKER",
    shortLabel: "Genn.",
    name: "Gennaker",
    idealAngle: "Vent de côté / 3/4 arrière (70°–140°)",
    idealWind: "Vent moyen à fort (14–26 kt)",
    situation:
      "Grande voile puissante quand le vent vient du côté : elle fait glisser votre voilier rapidement sur les longs bords.",
  },
  SPI: {
    id: "SPI",
    shortLabel: "Spi",
    name: "Spinnaker (Spi)",
    idealAngle: "Vent dans le dos (110°–180°)",
    idealWind: "Vent arrière / portant",
    situation:
      "Grand ballon qui se gonfle devant le bateau comme un parachute : idéal quand le vent vous pousse par derrière.",
  },
};

export function sailEfficiency(sail: Boat["current_sail"], absTwa: number, tws: number): number {
  const optimal = bestSailFor(absTwa, tws);
  if (sail === optimal) return 1.0;
  const ranges: Record<Boat["current_sail"], [number, number]> = {
    JIB: [28, 115],
    LIGHT_JIB: [28, 105],
    CODE_0: [50, 125],
    GENNAKER: [65, 155],
    SPI: [100, 180],
  };
  const [lo, hi] = ranges[sail] ?? [30, 180];
  if (absTwa >= lo && absTwa <= hi) return 0.91;
  const dist = Math.min(Math.abs(absTwa - lo), Math.abs(absTwa - hi));
  return Math.max(0.62, 0.91 - dist * 0.006);
}

const R_EARTH_NM = 3440.065;

export function moveGeodesic(lat: number, lon: number, headingDeg: number, distNm: number): [number, number] {
  if (distNm <= 0) return [lat, lon];
  const brg = (headingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lon1 = (lon * Math.PI) / 180;
  const d = distNm / R_EARTH_NM;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brg));
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brg) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );
  const newLat = Math.max(-85, Math.min(85, (lat2 * 180) / Math.PI));
  const newLon = (((((lon2 * 180) / Math.PI) + 180) % 360) + 360) % 360 - 180;
  return [newLat, newLon];
}

export function distanceNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH_NM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return normalizeAngle((Math.atan2(y, x) * 180) / Math.PI);
}

export function computeDtfNm(lat: number, lon: number, checkpoints: Checkpoint[], nextIdx: number): number {
  if (nextIdx >= checkpoints.length) return 0;
  let total = 0;
  let cLat = lat;
  let cLon = lon;
  for (let i = nextIdx; i < checkpoints.length; i++) {
    total += distanceNm(cLat, cLon, checkpoints[i].lat, checkpoints[i].lon);
    cLat = checkpoints[i].lat;
    cLon = checkpoints[i].lon;
  }
  return Number(total.toFixed(2));
}

export function computeProjection24h(
  lat: number,
  lon: number,
  mode: "HDG" | "TWA",
  targetValue: number,
  boatClass: string,
  orders: ScheduledOrder[],
  routeWaypoints: { lat: number; lon: number }[] = []
): ProjectionPoint[] {
  const pts: ProjectionPoint[] = [
    { timestamp: new Date().toISOString(), offset_hours: 0, lat, lon, speed: 0, heading: targetValue, grounded: false },
  ];
  let curLat = lat;
  let curLon = lon;
  let curMode = mode;
  let curTarget = targetValue;
  let wpIdx = 0;
  const nowMs = Date.now();
  const pending = orders.filter((o) => !o.executed).map((o) => ({ ...o, _done: false }));

  for (let step = 1; step <= 48; step++) {
    const offsetH = step * 0.5;
    const stepMs = nowMs + offsetH * 3600_000;
    for (const o of pending) {
      if (o._done) continue;
      if (o.order_type === "TIME" && o.execute_at && stepMs >= new Date(o.execute_at).getTime()) {
        curMode = o.mode;
        curTarget = o.target_value;
        o._done = true;
      } else if (o.order_type === "WAYPOINT" && o.waypoint_lat != null && o.waypoint_lon != null) {
        if (distanceNm(curLat, curLon, o.waypoint_lat, o.waypoint_lon) <= 3) {
          curMode = o.mode;
          curTarget = o.target_value;
          o._done = true;
        }
      }
    }
    const wind = computeWindAt(curLat, curLon, offsetH);

    // If user has chained route waypoints, steer sequentially toward each waypoint
    let hdg: number;
    if (wpIdx < routeWaypoints.length) {
      let targetWp = routeWaypoints[wpIdx];
      while (wpIdx < routeWaypoints.length && distanceNm(curLat, curLon, targetWp.lat, targetWp.lon) <= 3.0) {
        wpIdx++;
        if (wpIdx < routeWaypoints.length) targetWp = routeWaypoints[wpIdx];
      }
      if (wpIdx < routeWaypoints.length) {
        hdg = bearingDeg(curLat, curLon, targetWp.lat, targetWp.lon);
        curMode = "HDG";
        curTarget = hdg;
      } else {
        hdg = curMode === "TWA" ? headingFromTwa(wind.twd, curTarget) : normalizeAngle(curTarget);
      }
    } else {
      hdg = curMode === "TWA" ? headingFromTwa(wind.twd, curTarget) : normalizeAngle(curTarget);
    }

    const twa = Math.abs(computeSignedTwa(hdg, wind.twd));
    const bsp = polarSpeed(boatClass, twa, wind.tws);
    const stepDist = bsp * 0.5;
    if (wpIdx < routeWaypoints.length) {
      const distToWp = distanceNm(curLat, curLon, routeWaypoints[wpIdx].lat, routeWaypoints[wpIdx].lon);
      if (distToWp <= stepDist) {
        curLat = routeWaypoints[wpIdx].lat;
        curLon = routeWaypoints[wpIdx].lon;
        wpIdx++;
      } else {
        const [nLat, nLon] = moveGeodesic(curLat, curLon, hdg, stepDist);
        curLat = nLat;
        curLon = nLon;
      }
    } else {
      const [nLat, nLon] = moveGeodesic(curLat, curLon, hdg, stepDist);
      curLat = nLat;
      curLon = nLon;
    }

    pts.push({
      timestamp: new Date(stepMs).toISOString(),
      offset_hours: offsetH,
      lat: Number(curLat.toFixed(5)),
      lon: Number(curLon.toFixed(5)),
      speed: Number(bsp.toFixed(2)),
      heading: Number(hdg.toFixed(1)),
      grounded: false,
    });
  }
  return pts;
}
