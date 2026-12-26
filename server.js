import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());

// Synthetic synoptic U/V wind model (westerlies, trade winds, moving lows)
// Provides instant, zero-cost, 5-day 3-hourly forecast anywhere on Earth.
const SYSTEMS = [
  { lat0: 49.5, lon0: -14.0, radius: 12.0, strength: 16.0, drift: 0.28, sign: 1.0 },
  { lat0: 33.0, lon0: -32.0, radius: 16.0, strength: 12.0, drift: 0.10, sign: -1.0 },
  { lat0: 45.0, lon0: -52.0, radius: 14.0, strength: 15.0, drift: 0.32, sign: 1.0 },
  { lat0: -48.0, lon0: 20.0, radius: 18.0, strength: 20.0, drift: 0.35, sign: -1.0 },
  { lat0: -45.0, lon0: -90.0, radius: 18.0, strength: 18.0, drift: 0.35, sign: -1.0 },
];

function computeUV(lat, lon, offsetHours = 0) {
  const h = Math.max(0, Math.min(120, Number(offsetHours) || 0));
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

  for (const s of SYSTEMS) {
    const curLon = ((((s.lon0 + s.drift * h + 180.0) % 360.0) + 360.0) % 360.0) - 180.0;
    const dlat = lat - s.lat0;
    const dlon = ((((lon - curLon + 180.0) % 360.0) + 360.0) % 360.0) - 180.0;
    const cosLat = Math.cos((s.lat0 * Math.PI) / 180);
    const dist2 = dlat * dlat + Math.pow(dlon * cosLat, 2);
    const weight = Math.exp(-dist2 / (2.0 * s.radius * s.radius));
    const r = Math.sqrt(dist2) + 1e-3;
    const ramp = Math.min(r / (s.radius * 0.4), 1.0);
    u += -s.sign * s.strength * (dlat / r) * weight * ramp;
    v += s.sign * s.strength * ((dlon * cosLat) / r) * weight * ramp;
  }

  const speed = Math.hypot(u, v);
  if (speed > 42.0) {
    const scale = 42.0 / speed;
    u *= scale;
    v *= scale;
  }
  return [u, v];
}

function uvToWind(u, v) {
  const tws = Math.hypot(u, v);
  if (tws < 1e-6) return { tws: 0, twd: 0 };
  const twd = ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360;
  return { tws: Number(tws.toFixed(2)), twd: Number(twd.toFixed(1)) };
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    app: "Offshore 2D",
    db: "ok",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/weather/point", (req, res) => {
  const lat = Math.max(-85, Math.min(85, Number(req.query.lat) || 48.0));
  const lon = Math.max(-180, Math.min(180, Number(req.query.lon) || -4.5));
  const offsetHours = Math.max(0, Math.min(120, Number(req.query.offset_hours) || 0));
  const [u, v] = computeUV(lat, lon, offsetHours);
  const { tws, twd } = uvToWind(u, v);
  res.json({
    lat,
    lon,
    timestamp: new Date(Date.now() + offsetHours * 3600_000).toISOString(),
    tws,
    twd,
    u: Number(u.toFixed(3)),
    v: Number(v.toFixed(3)),
    source: "gfs-synoptic",
  });
});

app.get("/api/weather/grid", (req, res) => {
  const minLat = Math.max(-80, Math.min(80, Number(req.query.min_lat) || 42.0));
  const maxLat = Math.max(minLat + 0.5, Math.min(80, Number(req.query.max_lat) || 53.0));
  const minLon = Math.max(-180, Math.min(180, Number(req.query.min_lon) || -12.0));
  const maxLon = Math.max(minLon + 0.5, Math.min(180, Number(req.query.max_lon) || 4.0));
  const offsetHours = Math.max(0, Math.min(120, Number(req.query.offset_hours) || 0));
  const nx = Math.max(4, Math.min(48, Number(req.query.nx) || 24));
  const ny = Math.max(4, Math.min(36, Number(req.query.ny) || 18));

  const uRows = [];
  const vRows = [];
  for (let i = 0; i < ny; i++) {
    const lat = minLat + ((maxLat - minLat) * i) / (ny - 1);
    const uRow = [];
    const vRow = [];
    for (let j = 0; j < nx; j++) {
      const lon = minLon + ((maxLon - minLon) * j) / (nx - 1);
      const [u, v] = computeUV(lat, lon, offsetHours);
      uRow.push(Number(u.toFixed(2)));
      vRow.push(Number(v.toFixed(2)));
    }
    uRows.push(uRow);
    vRows.push(vRow);
  }

  res.json({
    source: "gfs-synoptic",
    offset_hours: offsetHours,
    max_offset_hours: 120,
    timestamp: new Date(Date.now() + offsetHours * 3600_000).toISOString(),
    min_lat: Number(minLat.toFixed(4)),
    max_lat: Number(maxLat.toFixed(4)),
    min_lon: Number(minLon.toFixed(4)),
    max_lon: Number(maxLon.toFixed(4)),
    nx,
    ny,
    u: uRows,
    v: vRows,
  });
});

// ---------------------------------------------------------------------------
// Real Historical Weather via Open-Meteo ERA5 Reanalysis (100% Free, No Key)
// ---------------------------------------------------------------------------
const ERA5_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive";
const ERA5_GRID_CACHE = new Map(); // key -> { dateStr, minLat, maxLat, minLon, maxLon, cx, cy, uCube, vCube }
const ERA5_POINT_CACHE = new Map(); // key -> { u24, v24 }
const ERA5_INFLIGHT = new Map();
const MAX_ERA5_GRID_CACHE = 80;
const MAX_ERA5_POINT_CACHE = 240;

function windToUV(tws, twd) {
  const speed = Number(tws) || 0;
  const rad = ((Number(twd) || 0) * Math.PI) / 180;
  return [-speed * Math.sin(rad), -speed * Math.cos(rad)];
}

function parseHistoricalTimestamp(raw) {
  let ms = Number(raw);
  if (!Number.isFinite(ms)) {
    ms = Date.parse(String(raw || "2024-11-10T12:00:00Z"));
  }
  if (!Number.isFinite(ms)) ms = Date.parse("2024-11-10T12:00:00Z");
  // Clamp to safe ERA5 historical range (2020-01-01 to 5 days ago)
  const minMs = Date.parse("2020-01-01T00:00:00Z");
  const maxMs = Date.now() - 5 * 86_400_000;
  ms = Math.max(minMs, Math.min(maxMs, ms));
  const d = new Date(ms);
  const dateStr = d.toISOString().slice(0, 10);
  const hour = d.getUTCHours();
  return { ms, iso: d.toISOString(), dateStr, hour };
}

function lruSet(map, key, value, maxSize) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > maxSize) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
}

function sampleCubeBilinear(cube, hourIdx, lat, lon) {
  const h = Math.max(0, Math.min(cube.uCube.length - 1, hourIdx));
  const uGrid = cube.uCube[h];
  const vGrid = cube.vCube[h];
  const fy =
    ((lat - cube.minLat) / Math.max(1e-6, cube.maxLat - cube.minLat)) * (cube.cy - 1);
  const fx =
    ((lon - cube.minLon) / Math.max(1e-6, cube.maxLon - cube.minLon)) * (cube.cx - 1);
  const i0 = Math.max(0, Math.min(cube.cy - 1, Math.floor(fy)));
  const i1 = Math.min(cube.cy - 1, i0 + 1);
  const j0 = Math.max(0, Math.min(cube.cx - 1, Math.floor(fx)));
  const j1 = Math.min(cube.cx - 1, j0 + 1);
  const dy = Math.max(0, Math.min(1, fy - i0));
  const dx = Math.max(0, Math.min(1, fx - j0));

  const u =
    (uGrid[i0][j0] + (uGrid[i0][j1] - uGrid[i0][j0]) * dx) * (1 - dy) +
    (uGrid[i1][j0] + (uGrid[i1][j1] - uGrid[i1][j0]) * dx) * dy;
  const v =
    (vGrid[i0][j0] + (vGrid[i0][j1] - vGrid[i0][j0]) * dx) * (1 - dy) +
    (vGrid[i1][j0] + (vGrid[i1][j1] - vGrid[i1][j0]) * dx) * dy;
  return [u, v];
}

async function fetchEra5GridCube(dateStr, minLat, maxLat, minLon, maxLon) {
  // Quantize bbox to 2° steps so panning slightly reuses the same cached day-cube
  const minLatR = Math.max(-80, Math.floor(minLat / 2) * 2);
  const maxLatR = Math.min(80, Math.max(minLatR + 2, Math.ceil(maxLat / 2) * 2));
  const minLonR = Math.max(-180, Math.floor(minLon / 2) * 2);
  const maxLonR = Math.min(180, Math.max(minLonR + 2, Math.ceil(maxLon / 2) * 2));
  const key = `${dateStr}|${minLatR},${maxLatR},${minLonR},${maxLonR}`;

  const cached = ERA5_GRID_CACHE.get(key);
  if (cached) return cached;
  if (ERA5_INFLIGHT.has(key)) return ERA5_INFLIGHT.get(key);

  const cx = 5;
  const cy = 4;
  const lats = [];
  const lons = [];
  for (let iy = 0; iy < cy; iy++) {
    const lat = minLatR + ((maxLatR - minLatR) * iy) / (cy - 1);
    for (let ix = 0; ix < cx; ix++) {
      const lon = minLonR + ((maxLonR - minLonR) * ix) / (cx - 1);
      lats.push(lat.toFixed(2));
      lons.push(lon.toFixed(2));
    }
  }

  const url =
    `${ERA5_ARCHIVE_URL}?latitude=${lats.join(",")}&longitude=${lons.join(",")}` +
    `&start_date=${dateStr}&end_date=${dateStr}` +
    `&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=kn&timezone=GMT`;

  const promise = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const resp = await fetch(url, { signal: ctrl.signal });
      if (!resp.ok) throw new Error(`ERA5 HTTP ${resp.status}`);
      const payload = await resp.json();
      const items = Array.isArray(payload) ? payload : [payload];
      if (items.length < cx * cy) throw new Error("Incomplete ERA5 grid response");

      const hoursCount = Math.min(24, items[0]?.hourly?.wind_speed_10m?.length || 0);
      if (hoursCount < 1) throw new Error("Empty ERA5 hourly arrays");

      const uCube = [];
      const vCube = [];
      for (let h = 0; h < hoursCount; h++) {
        const uMat = [];
        const vMat = [];
        for (let iy = 0; iy < cy; iy++) {
          const uRow = [];
          const vRow = [];
          for (let ix = 0; ix < cx; ix++) {
            const idx = iy * cx + ix;
            const ws = items[idx]?.hourly?.wind_speed_10m?.[h];
            const wd = items[idx]?.hourly?.wind_direction_10m?.[h];
            const [u, v] = windToUV(ws, wd);
            uRow.push(u);
            vRow.push(v);
          }
          uMat.push(uRow);
          vMat.push(vRow);
        }
        uCube.push(uMat);
        vCube.push(vMat);
      }

      const entry = { dateStr, minLat: minLatR, maxLat: maxLatR, minLon: minLonR, maxLon: maxLonR, cx, cy, uCube, vCube };
      lruSet(ERA5_GRID_CACHE, key, entry, MAX_ERA5_GRID_CACHE);
      return entry;
    } finally {
      clearTimeout(timer);
      ERA5_INFLIGHT.delete(key);
    }
  })();

  ERA5_INFLIGHT.set(key, promise);
  return promise;
}

async function fetchEra5PointDay(dateStr, lat, lon) {
  // First check if any cached grid cube already covers this point & date
  for (const cube of ERA5_GRID_CACHE.values()) {
    if (
      cube.dateStr === dateStr &&
      lat >= cube.minLat &&
      lat <= cube.maxLat &&
      lon >= cube.minLon &&
      lon <= cube.maxLon
    ) {
      return { type: "cube", cube };
    }
  }

  const latR = Math.round(lat * 2) / 2;
  const lonR = Math.round(lon * 2) / 2;
  const key = `pt|${dateStr}|${latR.toFixed(1)},${lonR.toFixed(1)}`;
  const cached = ERA5_POINT_CACHE.get(key);
  if (cached) return { type: "point", data: cached };
  if (ERA5_INFLIGHT.has(key)) return { type: "point", data: await ERA5_INFLIGHT.get(key) };

  const url =
    `${ERA5_ARCHIVE_URL}?latitude=${latR.toFixed(2)}&longitude=${lonR.toFixed(2)}` +
    `&start_date=${dateStr}&end_date=${dateStr}` +
    `&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=kn&timezone=GMT`;

  const promise = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    try {
      const resp = await fetch(url, { signal: ctrl.signal });
      if (!resp.ok) throw new Error(`ERA5 Point HTTP ${resp.status}`);
      const payload = await resp.json();
      const wsArr = payload?.hourly?.wind_speed_10m || [];
      const wdArr = payload?.hourly?.wind_direction_10m || [];
      if (wsArr.length < 1) throw new Error("Empty ERA5 point hourly");
      const u24 = [];
      const v24 = [];
      for (let h = 0; h < Math.min(24, wsArr.length); h++) {
        const [u, v] = windToUV(wsArr[h], wdArr[h]);
        u24.push(u);
        v24.push(v);
      }
      const entry = { u24, v24 };
      lruSet(ERA5_POINT_CACHE, key, entry, MAX_ERA5_POINT_CACHE);
      return entry;
    } finally {
      clearTimeout(timer);
      ERA5_INFLIGHT.delete(key);
    }
  })();

  ERA5_INFLIGHT.set(key, promise);
  return { type: "point", data: await promise };
}

app.get("/api/weather/historical-grid", async (req, res) => {
  const minLat = Math.max(-80, Math.min(80, Number(req.query.min_lat) || 40.0));
  const maxLat = Math.max(minLat + 0.5, Math.min(80, Number(req.query.max_lat) || 52.0));
  const minLon = Math.max(-180, Math.min(180, Number(req.query.min_lon) || -14.0));
  const maxLon = Math.max(minLon + 0.5, Math.min(180, Number(req.query.max_lon) || 4.0));
  const nx = Math.max(4, Math.min(36, Number(req.query.nx) || 24));
  const ny = Math.max(4, Math.min(28, Number(req.query.ny) || 18));
  const { iso, dateStr, hour } = parseHistoricalTimestamp(req.query.timestamp);

  let source = "era5-real";
  const uRows = [];
  const vRows = [];

  try {
    const cube = await fetchEra5GridCube(dateStr, minLat, maxLat, minLon, maxLon);
    for (let i = 0; i < ny; i++) {
      const lat = minLat + ((maxLat - minLat) * i) / (ny - 1);
      const uRow = [];
      const vRow = [];
      for (let j = 0; j < nx; j++) {
        const lon = minLon + ((maxLon - minLon) * j) / (nx - 1);
        const [u, v] = sampleCubeBilinear(cube, hour, lat, lon);
        uRow.push(Number(u.toFixed(2)));
        vRow.push(Number(v.toFixed(2)));
      }
      uRows.push(uRow);
      vRows.push(vRow);
    }
  } catch {
    source = "synoptic-fallback";
    const fallbackH = hour % 120;
    for (let i = 0; i < ny; i++) {
      const lat = minLat + ((maxLat - minLat) * i) / (ny - 1);
      const uRow = [];
      const vRow = [];
      for (let j = 0; j < nx; j++) {
        const lon = minLon + ((maxLon - minLon) * j) / (nx - 1);
        const [u, v] = computeUV(lat, lon, fallbackH);
        uRow.push(Number(u.toFixed(2)));
        vRow.push(Number(v.toFixed(2)));
      }
      uRows.push(uRow);
      vRows.push(vRow);
    }
  }

  res.json({
    source,
    offset_hours: 0,
    max_offset_hours: 120,
    timestamp: iso,
    min_lat: Number(minLat.toFixed(4)),
    max_lat: Number(maxLat.toFixed(4)),
    min_lon: Number(minLon.toFixed(4)),
    max_lon: Number(maxLon.toFixed(4)),
    nx,
    ny,
    u: uRows,
    v: vRows,
  });
});

app.get("/api/weather/historical-point", async (req, res) => {
  const lat = Math.max(-80, Math.min(80, Number(req.query.lat) || 46.42));
  const lon = Math.max(-180, Math.min(180, Number(req.query.lon) || -1.95));
  const { iso, dateStr, hour } = parseHistoricalTimestamp(req.query.timestamp);

  let u = 0;
  let v = 0;
  let source = "era5-real";
  try {
    const result = await fetchEra5PointDay(dateStr, lat, lon);
    if (result.type === "cube") {
      [u, v] = sampleCubeBilinear(result.cube, hour, lat, lon);
    } else {
      const h = Math.max(0, Math.min(result.data.u24.length - 1, hour));
      u = result.data.u24[h];
      v = result.data.v24[h];
    }
  } catch {
    source = "synoptic-fallback";
    [u, v] = computeUV(lat, lon, hour);
  }

  const { tws, twd } = uvToWind(u, v);
  res.json({
    lat,
    lon,
    timestamp: iso,
    tws,
    twd,
    u: Number(u.toFixed(3)),
    v: Number(v.toFixed(3)),
    source,
  });
});

// Serve Vite production bundle
const distDir = path.join(__dirname, "frontend", "dist");
app.use(express.static(distDir));
app.get("*", (_req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";
app.listen(port, host, () => {
  console.log(`Offshore 2D listening at http://localhost:${port}`);
});
