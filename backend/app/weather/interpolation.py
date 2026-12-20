from dataclasses import dataclass
import math
from typing import Tuple

import numpy as np


def wind_to_uv(tws_kt: float, twd_deg: float) -> Tuple[float, float]:
    """Convert meteorological wind (TWS in knots, TWD degrees FROM where wind blows) to U/V flow vector."""
    rad = math.radians(twd_deg % 360.0)
    u = -tws_kt * math.sin(rad)
    v = -tws_kt * math.cos(rad)
    return u, v


def uv_to_wind(u: float, v: float) -> Tuple[float, float]:
    """Convert U/V flow vector back to meteorological (TWS in knots, TWD in [0, 360))."""
    tws = math.hypot(u, v)
    if tws < 1e-9:
        return 0.0, 0.0
    twd = (math.degrees(math.atan2(-u, -v)) + 360.0) % 360.0
    return tws, twd


@dataclass
class WindGrid:
    source: str
    fetched_at: str
    times: np.ndarray  # shape (T,), UTC epoch seconds, sorted ascending
    lats: np.ndarray   # shape (Nlat,), sorted ascending
    lons: np.ndarray   # shape (Nlon,), sorted ascending
    u: np.ndarray      # shape (T, Nlat, Nlon), knots
    v: np.ndarray      # shape (T, Nlat, Nlon), knots


def _bracket_index(arr: np.ndarray, value: float) -> Tuple[int, int, float]:
    """Return (idx0, idx1, frac) for linear interpolation in sorted 1D array, clamped to bounds."""
    n = len(arr)
    if n == 1 or value <= arr[0]:
        return 0, 0, 0.0
    if value >= arr[-1]:
        return n - 1, n - 1, 0.0
    idx1 = int(np.searchsorted(arr, value, side="right"))
    idx0 = idx1 - 1
    denom = float(arr[idx1] - arr[idx0])
    frac = 0.0 if denom == 0.0 else float((value - arr[idx0]) / denom)
    return idx0, idx1, frac


def _bilinear_slice(field: np.ndarray, i0: int, i1: int, fy: float, j0: int, j1: int, fx: float) -> float:
    q00 = float(field[i0, j0])
    q01 = float(field[i0, j1])
    q10 = float(field[i1, j0])
    q11 = float(field[i1, j1])
    r0 = q00 + (q01 - q00) * fx
    r1 = q10 + (q11 - q10) * fx
    return r0 + (r1 - r0) * fy


def interpolate_uv(grid: WindGrid, lat: float, lon: float, timestamp_s: float) -> Tuple[float, float]:
    """Bilinear spatial + linear temporal interpolation on U/V wind components."""
    # Normalize longitude to [-180, 180]
    norm_lon = ((lon + 180.0) % 360.0) - 180.0

    t0, t1, ft = _bracket_index(grid.times, timestamp_s)
    i0, i1, fy = _bracket_index(grid.lats, lat)
    j0, j1, fx = _bracket_index(grid.lons, norm_lon)

    u_t0 = _bilinear_slice(grid.u[t0], i0, i1, fy, j0, j1, fx)
    v_t0 = _bilinear_slice(grid.v[t0], i0, i1, fy, j0, j1, fx)

    if t0 == t1 or ft == 0.0:
        return u_t0, v_t0

    u_t1 = _bilinear_slice(grid.u[t1], i0, i1, fy, j0, j1, fx)
    v_t1 = _bilinear_slice(grid.v[t1], i0, i1, fy, j0, j1, fx)

    u = u_t0 + (u_t1 - u_t0) * ft
    v = v_t0 + (v_t1 - v_t0) * ft
    return u, v


def interpolate_wind(grid: WindGrid, lat: float, lon: float, timestamp_s: float) -> Tuple[float, float, float, float]:
    """Interpolate (tws_kt, twd_deg, u, v) at (lat, lon, timestamp_s)."""
    u, v = interpolate_uv(grid, lat, lon, timestamp_s)
    tws, twd = uv_to_wind(u, v)
    return tws, twd, u, v
