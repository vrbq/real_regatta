import { WEATHER_SYSTEMS } from "./sailing";

/**
 * Antarctic Ice Exclusion Zone (ZEA - Zone d'Exclusion Antarctique)
 * Inspired by the Vendée Globe southern safety limit: boats must stay NORTH of this line.
 * Ordered by longitude from -180 to +180.
 */
export const ICE_LIMIT_POINTS: [number, number][] = [
  [-180, -55.0],
  [-155, -55.5],
  [-130, -56.0],
  [-100, -57.0],
  [-75, -58.0],
  [-60, -56.5],
  [-45, -50.5],
  [-25, -47.0],
  [0, -45.5],
  [25, -45.0],
  [55, -45.5],
  [85, -46.5],
  [115, -49.0],
  [145, -52.0],
  [170, -54.0],
  [180, -55.0],
];

function wrapLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Returns the maximum allowed southern latitude (negative degrees) at a given longitude.
 * Any latitude strictly south of (less than) this value is inside the Ice Exclusion Zone.
 */
export function getIceLimitLat(lon: number): number {
  const wLon = wrapLon(lon);
  for (let i = 0; i < ICE_LIMIT_POINTS.length - 1; i++) {
    const [lon0, lat0] = ICE_LIMIT_POINTS[i];
    const [lon1, lat1] = ICE_LIMIT_POINTS[i + 1];
    if (wLon >= lon0 && wLon <= lon1) {
      const t = lon1 === lon0 ? 0 : (wLon - lon0) / (lon1 - lon0);
      return lat0 + (lat1 - lat0) * t;
    }
  }
  return -55.0;
}

export function isInsideIceZone(lat: number, lon: number): boolean {
  return lat < getIceLimitLat(lon);
}

/**
 * Builds GeoJSON polygon (shaded exclusion zone) + polyline (ZEA boundary) for MapLibre.
 */
export function buildIceZoneGeoJson(): {
  line: GeoJSON.FeatureCollection;
  polygon: GeoJSON.FeatureCollection;
} {
  const line: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { label: "ZEA — Zone d'Exclusion des Glaces" },
        geometry: {
          type: "LineString",
          coordinates: ICE_LIMIT_POINTS,
        },
      },
    ],
  };

  const ring: [number, number][] = [
    ...ICE_LIMIT_POINTS,
    [180, -82],
    [-180, -82],
    ICE_LIMIT_POINTS[0],
  ];

  const polygon: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { label: "ZEA" },
        geometry: {
          type: "Polygon",
          coordinates: [ring],
        },
      },
    ],
  };

  return { line, polygon };
}

/**
 * Computes Mean Sea Level Pressure (hPa) consistent with the synoptic weather systems
 * defined in sailing.ts so isobars align visually with the wind particle vortices.
 */
export function computePressureHpa(lat: number, lon: number, offsetHours = 0): number {
  const h = Math.max(0, Math.min(120, offsetHours));
  const absLat = Math.abs(lat);
  const lonRad = (lon * Math.PI) / 180;

  // Background climatological pressure: subtropical ridge (~30°) & subpolar trough (~55°)
  let p =
    1013.0 +
    7.5 * Math.exp(-Math.pow((absLat - 30.0) / 11.0, 2)) -
    10.5 * Math.exp(-Math.pow((absLat - 56.0) / 12.0, 2)) +
    2.0 * Math.cos(lonRad * 2.0 + h * 0.025);

  for (const s of WEATHER_SYSTEMS) {
    const curLon = wrapLon(s.lon0 + s.drift * h);
    const dlat = lat - s.lat0;
    const dlon = wrapLon(lon - curLon);
    const cosLat = Math.cos((s.lat0 * Math.PI) / 180);
    const dist2 = dlat * dlat + Math.pow(dlon * cosLat, 2);
    const weight = Math.exp(-dist2 / (2 * s.radius * s.radius));

    // In NH (lat0 >= 0): sign > 0 is cyclonic Low (D), sign < 0 is anticyclonic High (A)
    // In SH (lat0 < 0): sign < 0 is clockwise cyclonic Low (D), sign > 0 is High (A)
    const isLow = s.lat0 >= 0 ? s.sign > 0 : s.sign < 0;
    const delta = (isLow ? -1 : 1) * (s.strength * 1.15);
    p += delta * weight;
  }

  return p;
}

export interface PressureCenter {
  type: "D" | "A";
  lat: number;
  lon: number;
  hpa: number;
  label: string;
}

export function getPressureCenters(offsetHours = 0): PressureCenter[] {
  const h = Math.max(0, Math.min(120, offsetHours));
  return WEATHER_SYSTEMS.map((s) => {
    const lon = wrapLon(s.lon0 + s.drift * h);
    const isLow = s.lat0 >= 0 ? s.sign > 0 : s.sign < 0;
    const hpa = Math.round(computePressureHpa(s.lat0, lon, h));
    return {
      type: isLow ? "D" : "A",
      lat: s.lat0,
      lon,
      hpa,
      label: `${isLow ? "D" : "A"} ${hpa}`,
    };
  });
}

/**
 * Generates Marching Squares contour segments (every 4 hPa) for isobars
 * over the given geographic bounds.
 */
export function buildIsobarsGeoJson(
  bounds: { min_lat: number; max_lat: number; min_lon: number; max_lon: number },
  offsetHours = 0
): {
  lines: GeoJSON.FeatureCollection;
  centers: GeoJSON.FeatureCollection;
} {
  const minLat = Math.max(-72, bounds.min_lat - 8);
  const maxLat = Math.min(72, bounds.max_lat + 8);
  const minLon = Math.max(-180, bounds.min_lon - 10);
  const maxLon = Math.min(180, bounds.max_lon + 10);

  const spanLon = Math.max(10, maxLon - minLon);
  const spanLat = Math.max(8, maxLat - minLat);
  const nx = Math.min(54, Math.max(20, Math.round(spanLon / 2.2)));
  const ny = Math.min(40, Math.max(16, Math.round(spanLat / 1.8)));

  const lons: number[] = [];
  const lats: number[] = [];
  for (let i = 0; i <= nx; i++) lons.push(minLon + (spanLon * i) / nx);
  for (let j = 0; j <= ny; j++) lats.push(minLat + (spanLat * j) / ny);

  const grid: number[][] = [];
  for (let j = 0; j <= ny; j++) {
    const row: number[] = [];
    for (let i = 0; i <= nx; i++) {
      row.push(computePressureHpa(lats[j], lons[i], offsetHours));
    }
    grid.push(row);
  }

  const levels = [984, 988, 992, 996, 1000, 1004, 1008, 1012, 1016, 1020, 1024, 1028, 1032];
  const features: GeoJSON.Feature[] = [];

  const interp = (v0: number, v1: number, p0: number, p1: number, level: number): number => {
    const d = v1 - v0;
    if (Math.abs(d) < 1e-6) return (p0 + p1) / 2;
    const t = Math.max(0, Math.min(1, (level - v0) / d));
    return p0 + t * (p1 - p0);
  };

  for (const level of levels) {
    const multiCoords: [number, number][][] = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const bl = grid[j][i];
        const br = grid[j][i + 1];
        const tr = grid[j + 1][i + 1];
        const tl = grid[j + 1][i];

        const pts: [number, number][] = [];
        // Bottom edge
        if ((bl < level) !== (br < level)) {
          pts.push([interp(bl, br, lons[i], lons[i + 1], level), lats[j]]);
        }
        // Right edge
        if ((br < level) !== (tr < level)) {
          pts.push([lons[i + 1], interp(br, tr, lats[j], lats[j + 1], level)]);
        }
        // Top edge
        if ((tl < level) !== (tr < level)) {
          pts.push([interp(tl, tr, lons[i], lons[i + 1], level), lats[j + 1]]);
        }
        // Left edge
        if ((bl < level) !== (tl < level)) {
          pts.push([lons[i], interp(bl, tl, lats[j], lats[j + 1], level)]);
        }

        if (pts.length === 2) {
          multiCoords.push([pts[0], pts[1]]);
        } else if (pts.length === 4) {
          multiCoords.push([pts[0], pts[1]]);
          multiCoords.push([pts[2], pts[3]]);
        }
      }
    }

    if (multiCoords.length > 0) {
      features.push({
        type: "Feature",
        properties: {
          hpa: level,
          isLow: level <= 1008,
          isMajor: level % 8 === 0,
        },
        geometry: {
          type: "MultiLineString",
          coordinates: multiCoords,
        },
      });
    }
  }

  const centers: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: getPressureCenters(offsetHours).map((c) => ({
      type: "Feature",
      properties: {
        type: c.type,
        hpa: c.hpa,
        label: c.label,
        icon: c.type === "D" ? "pressure-low" : "pressure-high",
      },
      geometry: {
        type: "Point",
        coordinates: [c.lon, c.lat],
      },
    })),
  };

  return {
    lines: { type: "FeatureCollection", features },
    centers,
  };
}
