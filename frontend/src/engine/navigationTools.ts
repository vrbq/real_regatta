import { bearingDeg, distanceNm } from "./sailing";

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface RouteWaypoint {
  id: string;
  lat: number;
  lon: number;
}

export interface RulerSegment {
  from: GeoPoint;
  to: GeoPoint;
  distanceNm: number;
  bearingDeg: number;
  etaHours: number | null;
}

export interface RulerMetrics {
  segments: RulerSegment[];
  totalNm: number;
  lastBearingDeg: number | null;
  totalEtaHours: number | null;
}

/**
 * Computes geodesic distances, bearings, and estimated travel time (ETA)
 * across an ordered list of points clicked/tapped on the nautical chart.
 */
export function computeRulerMetrics(
  points: GeoPoint[],
  referenceSpeedKt: number
): RulerMetrics {
  if (points.length < 2) {
    return {
      segments: [],
      totalNm: 0,
      lastBearingDeg: null,
      totalEtaHours: null,
    };
  }

  const safeSpeed = referenceSpeedKt > 0.5 ? referenceSpeedKt : 0;
  const segments: RulerSegment[] = [];
  let totalNm = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    const dist = distanceNm(from.lat, from.lon, to.lat, to.lon);
    const brg = bearingDeg(from.lat, from.lon, to.lat, to.lon);
    const eta = safeSpeed > 0 ? dist / safeSpeed : null;
    totalNm += dist;
    segments.push({
      from,
      to,
      distanceNm: Number(dist.toFixed(1)),
      bearingDeg: Math.round(brg),
      etaHours: eta !== null ? Number(eta.toFixed(1)) : null,
    });
  }

  return {
    segments,
    totalNm: Number(totalNm.toFixed(1)),
    lastBearingDeg: segments[segments.length - 1].bearingDeg,
    totalEtaHours: safeSpeed > 0 ? Number((totalNm / safeSpeed).toFixed(1)) : null,
  };
}

/**
 * Computes total remaining distance from boat through a chain of waypoints.
 */
export function computeRouteChainDistanceNm(
  boatLat: number,
  boatLon: number,
  waypoints: RouteWaypoint[]
): number {
  if (waypoints.length === 0) return 0;
  let total = 0;
  let cLat = boatLat;
  let cLon = boatLon;
  for (const wp of waypoints) {
    total += distanceNm(cLat, cLon, wp.lat, wp.lon);
    cLat = wp.lat;
    cLon = wp.lon;
  }
  return Number(total.toFixed(1));
}

export function formatEtaHours(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return "--";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  if (h >= 48) {
    const days = Math.floor(h / 24);
    const remH = h % 24;
    return `${days}j ${remH}h`;
  }
  return m > 0 ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}
