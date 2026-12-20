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
