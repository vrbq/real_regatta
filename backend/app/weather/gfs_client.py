from datetime import datetime, timezone
import json
import logging
from pathlib import Path
from typing import Optional

import httpx
import numpy as np

from app.core.config import settings
from app.weather.interpolation import WindGrid, interpolate_wind, wind_to_uv

logger = logging.getLogger(__name__)


def generate_synthetic_grid(
    min_lat: float = -65.0,
    max_lat: float = 65.0,
    min_lon: float = -180.0,
    max_lon: float = 180.0,
    step_deg: float = 2.0,
    base_time: Optional[datetime] = None,
    hours: int = 120,
    step_hours: int = 3,
) -> WindGrid:
    """Generate a realistic synoptic global/regional U/V wind grid with westerlies, trade winds, and moving lows."""
    now = (base_time or datetime.now(timezone.utc)).replace(minute=0, second=0, microsecond=0)
    t_count = hours // step_hours + 1
    times = np.array([now.timestamp() + h * step_hours * 3600.0 for h in range(t_count)], dtype=np.float64)

    lats = np.arange(min_lat, max_lat + 1e-6, step_deg, dtype=np.float64)
    lons = np.arange(min_lon, max_lon + 1e-6, step_deg, dtype=np.float64)
    lon_grid, lat_grid = np.meshgrid(lons, lats)  # shape (Nlat, Nlon)

    u_arr = np.zeros((t_count, len(lats), len(lons)), dtype=np.float32)
    v_arr = np.zeros((t_count, len(lats), len(lons)), dtype=np.float32)

    lat_rad = np.radians(lat_grid)
    lon_rad = np.radians(lon_grid)

    # Synoptic vortices (low/high pressure systems drifting eastward)
    systems = [
        # (lat0, lon0, radius_deg, strength_kt, drift_deg_per_hour, sign)
        (49.5, -14.0, 12.0, 16.0, 0.28, 1.0),   # North Atlantic low (cyclonic)
        (33.0, -32.0, 16.0, 12.0, 0.10, -1.0),  # Azores high (anticyclonic)
        (45.0, -52.0, 14.0, 15.0, 0.32, 1.0),   # Newfoundland low
        (-48.0, 20.0, 18.0, 20.0, 0.35, -1.0),  # Southern Ocean low (SH cyclonic = clockwise)
        (-45.0, -90.0, 18.0, 18.0, 0.35, -1.0), # South Pacific low
    ]

    for ti in range(t_count):
        h = ti * step_hours
        # Planetary zonal belts: Trade winds (-25..25), Westerlies (35..60 & -60..-35)
        abs_lat = np.abs(lat_grid)
        # Westerlies positive U (blowing east), trades negative U (blowing west)
        u_base = (
            15.0 * np.exp(-((abs_lat - 48.0) / 14.0) ** 2)
            - 14.0 * np.exp(-((abs_lat - 15.0) / 12.0) ** 2)
            + 3.5 * np.sin(lon_rad * 2.0 + h * 0.03) * np.cos(lat_rad)
        )
        # Slight meridional trade convergence & planetary waves
        v_base = (
            -4.0 * np.sin(lat_rad * 2.0) * np.exp(-((abs_lat - 16.0) / 15.0) ** 2)
            + 4.5 * np.cos(lon_rad * 3.0 - h * 0.04) * np.sin(lat_rad)
        )

        u_t = u_base.copy()
        v_t = v_base.copy()

        for s_lat, s_lon, radius, strength, drift, sign in systems:
            cur_lon = ((s_lon + drift * h + 180.0) % 360.0) - 180.0
            dlat = lat_grid - s_lat
            dlon = ((lon_grid - cur_lon + 180.0) % 360.0) - 180.0
            dist2 = dlat ** 2 + (dlon * np.cos(np.radians(s_lat))) ** 2
            weight = np.exp(-dist2 / (2.0 * (radius ** 2)))
            r = np.sqrt(dist2) + 1e-3
            # Tangential circulation around pressure center
            u_t += -sign * strength * (dlat / r) * weight * np.minimum(r / (radius * 0.4), 1.0)
            v_t += sign * strength * (dlon * np.cos(np.radians(s_lat)) / r) * weight * np.minimum(r / (radius * 0.4), 1.0)

        # Keep realistic sailing wind range (4 to 42 knots)
        speed = np.hypot(u_t, v_t)
        scale = np.where(speed > 42.0, 42.0 / np.maximum(speed, 1e-6), 1.0)
        u_arr[ti] = (u_t * scale).astype(np.float32)
        v_arr[ti] = (v_t * scale).astype(np.float32)

    return WindGrid(
        source="synthetic",
        fetched_at=now.isoformat(),
        times=times,
        lats=lats,
        lons=lons,
        u=u_arr,
        v=v_arr,
    )


def fetch_open_meteo_grid(
    min_lat: float,
    max_lat: float,
    min_lon: float,
    max_lon: float,
    step_deg: float = 0.5,
    timeout_s: float = 12.0,
) -> Optional[WindGrid]:
    """Fetch a regional 5-day 3-hourly GFS wind grid from Open-Meteo (free, no API key)."""
    lats = np.arange(min_lat, max_lat + 1e-6, step_deg, dtype=np.float64)
    lons = np.arange(min_lon, max_lon + 1e-6, step_deg, dtype=np.float64)
    if len(lats) * len(lons) > 120:
        # Coarsen step so request stays fast and well within Open-Meteo limits
        step_deg = max(step_deg, ((max_lat - min_lat) * (max_lon - min_lon) / 80.0) ** 0.5)
        lats = np.arange(min_lat, max_lat + 1e-6, step_deg, dtype=np.float64)
        lons = np.arange(min_lon, max_lon + 1e-6, step_deg, dtype=np.float64)

    coord_lats = []
    coord_lons = []
    for la in lats:
        for lo in lons:
            coord_lats.append(f"{la:.3f}")
            coord_lons.append(f"{lo:.3f}")

    url = "https://api.open-meteo.com/v1/gfs"
    params = {
        "latitude": ",".join(coord_lats),
        "longitude": ",".join(coord_lons),
        "hourly": "wind_speed_10m,wind_direction_10m",
        "wind_speed_unit": "kn",
        "forecast_days": 5,
        "timezone": "UTC",
    }

    try:
        with httpx.Client(timeout=timeout_s) as client:
            resp = client.get(url, params=params)
            resp.raise_for_status()
            payload = resp.json()
    except Exception as exc:
        logger.warning("Open-Meteo GFS fetch failed (%s); falling back to synthetic grid.", exc)
        return None

    items = payload if isinstance(payload, list) else [payload]
    if len(items) != len(lats) * len(lons):
        return None

    raw_times = items[0].get("hourly", {}).get("time", [])
    if not raw_times:
        return None

    # Downsample hourly to 3-hourly (0, 3, 6, ..., 120)
    indices = list(range(0, len(raw_times), 3))
    times = np.array(
        [datetime.fromisoformat(raw_times[idx]).replace(tzinfo=timezone.utc).timestamp() for idx in indices],
        dtype=np.float64,
    )
    u_arr = np.zeros((len(indices), len(lats), len(lons)), dtype=np.float32)
    v_arr = np.zeros((len(indices), len(lats), len(lons)), dtype=np.float32)

    k = 0
    for i in range(len(lats)):
        for j in range(len(lons)):
            hourly = items[k].get("hourly", {})
            speeds = hourly.get("wind_speed_10m", [])
            dirs = hourly.get("wind_direction_10m", [])
            for ti, src_idx in enumerate(indices):
                spd = float(speeds[src_idx] or 0.0)
                wdir = float(dirs[src_idx] or 0.0)
                u, v = wind_to_uv(spd, wdir)
                u_arr[ti, i, j] = u
                v_arr[ti, i, j] = v
            k += 1

    return WindGrid(
        source="open-meteo",
        fetched_at=datetime.now(timezone.utc).isoformat(),
        times=times,
        lats=lats,
        lons=lons,
        u=u_arr,
        v=v_arr,
    )


class WeatherService:
    """Manages cached global/regional U/V wind grids and point/grid queries."""

    def __init__(self, cache_dir: Optional[str] = None, enable_open_meteo: Optional[bool] = None):
        self.cache_dir = Path(cache_dir or settings.weather_cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.enable_open_meteo = settings.enable_open_meteo if enable_open_meteo is None else enable_open_meteo
        self._global_grid: Optional[WindGrid] = None
        self._regional_grid: Optional[WindGrid] = None

    def _cache_paths(self, key: str) -> tuple[Path, Path]:
        return self.cache_dir / f"{key}.npz", self.cache_dir / f"{key}.json"

    def _save_grid(self, key: str, grid: WindGrid) -> None:
        npz_path, meta_path = self._cache_paths(key)
        np.savez_compressed(npz_path, times=grid.times, lats=grid.lats, lons=grid.lons, u=grid.u, v=grid.v)
        meta_path.write_text(json.dumps({"source": grid.source, "fetched_at": grid.fetched_at}), encoding="utf-8")

    def _load_grid(self, key: str) -> Optional[WindGrid]:
        npz_path, meta_path = self._cache_paths(key)
        if not npz_path.exists() or not meta_path.exists():
            return None
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            fetched_at = datetime.fromisoformat(meta["fetched_at"])
            age_hours = (datetime.now(timezone.utc) - fetched_at).total_seconds() / 3600.0
            if age_hours > settings.weather_refresh_hours:
                return None
            data = np.load(npz_path)
            return WindGrid(
                source=meta["source"],
                fetched_at=meta["fetched_at"],
                times=data["times"],
                lats=data["lats"],
                lons=data["lons"],
                u=data["u"],
                v=data["v"],
            )
        except Exception:
            return None

    def get_global_grid(self, force_refresh: bool = False) -> WindGrid:
        if self._global_grid is not None and not force_refresh:
            return self._global_grid
        if not force_refresh:
            cached = self._load_grid("global_uv")
            if cached is not None:
                self._global_grid = cached
                return cached
        grid = generate_synthetic_grid(min_lat=-65.0, max_lat=65.0, min_lon=-180.0, max_lon=180.0, step_deg=2.5)
        self._save_grid("global_uv", grid)
        self._global_grid = grid
        return grid

    def refresh_regional_gfs(self, force: bool = False) -> WindGrid:
        """Refresh Channel / North-East Atlantic GFS grid from Open-Meteo (or fallback to synthetic)."""
        if not force and self._regional_grid is not None:
            return self._regional_grid
        if not force:
            cached = self._load_grid("europe_gfs")
            if cached is not None:
                self._regional_grid = cached
                return cached

        grid: Optional[WindGrid] = None
        if self.enable_open_meteo:
            grid = fetch_open_meteo_grid(min_lat=43.0, max_lat=52.0, min_lon=-10.0, max_lon=2.0, step_deg=1.0)
        if grid is None:
            grid = generate_synthetic_grid(min_lat=43.0, max_lat=52.0, min_lon=-10.0, max_lon=2.0, step_deg=0.5)
        self._save_grid("europe_gfs", grid)
        self._regional_grid = grid
        return grid

    def _select_grid_for_point(self, lat: float, lon: float) -> WindGrid:
        if self._regional_grid is not None:
            g = self._regional_grid
            if g.lats[0] <= lat <= g.lats[-1] and g.lons[0] <= lon <= g.lons[-1]:
                return g
        return self.get_global_grid()

    def get_wind_at(self, lat: float, lon: float, timestamp_s: Optional[float] = None) -> dict:
        ts = timestamp_s if timestamp_s is not None else datetime.now(timezone.utc).timestamp()
        grid = self._select_grid_for_point(lat, lon)
        tws, twd, u, v = interpolate_wind(grid, lat, lon, ts)
        return {
            "lat": lat,
            "lon": lon,
            "timestamp": datetime.fromtimestamp(ts, tz=timezone.utc).isoformat(),
            "tws": round(tws, 2),
            "twd": round(twd, 1),
            "u": round(u, 3),
            "v": round(v, 3),
            "source": grid.source,
        }

    def get_viewport_grid(
        self,
        min_lat: float,
        max_lat: float,
        min_lon: float,
        max_lon: float,
        offset_hours: float = 0.0,
        nx: int = 24,
        ny: int = 18,
    ) -> dict:
        """Return a sampled U/V grid over a viewport bounding box at T + offset_hours for wind particle rendering."""
        min_lat = max(-80.0, min(80.0, min_lat))
        max_lat = max(min_lat + 0.5, min(80.0, max_lat))
        min_lon = max(-180.0, min(180.0, min_lon))
        max_lon = max(min_lon + 0.5, min(180.0, max_lon))
        offset_hours = max(0.0, min(120.0, offset_hours))

        nx = max(4, min(48, nx))
        ny = max(4, min(36, ny))

        ts = datetime.now(timezone.utc).timestamp() + offset_hours * 3600.0
        lats = np.linspace(min_lat, max_lat, ny)
        lons = np.linspace(min_lon, max_lon, nx)

        # Use regional grid if viewport lies inside it, else global
        grid = self.get_global_grid()
        if self._regional_grid is not None:
            rg = self._regional_grid
            if rg.lats[0] <= min_lat and max_lat <= rg.lats[-1] and rg.lons[0] <= min_lon and max_lon <= rg.lons[-1]:
                grid = rg

        u_rows = []
        v_rows = []
        for la in lats:
            u_row = []
            v_row = []
            for lo in lons:
                _tws, _twd, u, v = interpolate_wind(grid, float(la), float(lo), ts)
                u_row.append(round(u, 2))
                v_row.append(round(v, 2))
            u_rows.append(u_row)
            v_rows.append(v_row)

        return {
            "source": grid.source,
            "offset_hours": offset_hours,
            "max_offset_hours": 120,
            "timestamp": datetime.fromtimestamp(ts, tz=timezone.utc).isoformat(),
            "min_lat": round(min_lat, 4),
            "max_lat": round(max_lat, 4),
            "min_lon": round(min_lon, 4),
            "max_lon": round(max_lon, 4),
            "nx": nx,
            "ny": ny,
            "u": u_rows,
            "v": v_rows,
        }


weather_service = WeatherService()
