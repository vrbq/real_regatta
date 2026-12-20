from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from app.core.config import settings
from app.engine.geodesy import move_geodesic
from app.engine.polars import PolarTable

SAIL_LIST = ["JIB", "LIGHT_JIB", "CODE_0", "GENNAKER", "SPI"]


def normalize_angle(deg: float) -> float:
    return float(deg % 360.0)


def compute_signed_twa(heading_deg: float, twd_deg: float) -> float:
    """Return signed True Wind Angle in [-180, +180].
    Positive = starboard tack (wind from right of bow); Negative = port tack (wind from left).
    """
    diff = ((twd_deg - heading_deg + 540.0) % 360.0) - 180.0
    return float(diff)


def heading_from_twa(twd_deg: float, signed_twa_deg: float) -> float:
    """Compute heading in [0, 360) that maintains signed_twa_deg relative to twd_deg."""
    return normalize_angle(twd_deg - signed_twa_deg)


def best_sail_for(abs_twa: float, tws_kt: float) -> str:
    """Determine optimal sail for a given True Wind Angle [0..180] and True Wind Speed (kt)."""
    if abs_twa <= 62.0:
        return "LIGHT_JIB" if tws_kt < 12.0 else "JIB"
    if abs_twa <= 105.0:
        if tws_kt < 14.0:
            return "CODE_0"
        return "JIB" if tws_kt > 26.0 else "GENNAKER"
    if abs_twa <= 140.0:
        return "GENNAKER" if tws_kt >= 20.0 else "SPI"
    return "SPI"


def sail_efficiency(sail: str, abs_twa: float, tws_kt: float) -> float:
    """Return multiplier in (0.65..1.0] for using `sail` in current (abs_twa, tws_kt) conditions."""
    optimal = best_sail_for(abs_twa, tws_kt)
    if sail == optimal:
        return 1.0
    # Reasonable degradation when sailing with a suboptimal sail
    ranges = {
        "JIB": (28.0, 115.0),
        "LIGHT_JIB": (28.0, 105.0),
        "CODE_0": (50.0, 125.0),
        "GENNAKER": (65.0, 155.0),
        "SPI": (100.0, 180.0),
    }
    lo, hi = ranges.get(sail, (30.0, 180.0))
    if lo <= abs_twa <= hi:
        return 0.93
    dist = min(abs(abs_twa - lo), abs(abs_twa - hi))
    return max(0.65, 0.93 - dist * 0.006)


@dataclass
class StepResult:
    heading: float
    signed_twa: float
    abs_twa: float
    sail: str
    sail_penalty_until: Optional[datetime]
    speed_kt: float
    next_lat: float
    next_lon: float


def compute_boat_step(
    lat: float,
    lon: float,
    mode: str,
    target_value: float,
    sail_mode: str,
    current_sail: str,
    sail_penalty_until: Optional[datetime],
    tws_kt: float,
    twd_deg: float,
    polar: PolarTable,
    dt_sim_seconds: float,
    now: Optional[datetime] = None,
    is_grounded: bool = False,
) -> StepResult:
    now_dt = now or datetime.now(timezone.utc)
    if now_dt.tzinfo is None:
        now_dt = now_dt.replace(tzinfo=timezone.utc)

    if mode == "TWA":
        signed_twa = max(-180.0, min(180.0, float(target_value)))
        heading = heading_from_twa(twd_deg, signed_twa)
    else:
        heading = normalize_angle(float(target_value))
        signed_twa = compute_signed_twa(heading, twd_deg)

    abs_twa = abs(signed_twa)

    # Sail management
    target_sail = best_sail_for(abs_twa, tws_kt) if sail_mode == "AUTO" else current_sail
    new_penalty_until = sail_penalty_until
    if new_penalty_until is not None and new_penalty_until.tzinfo is None:
        new_penalty_until = new_penalty_until.replace(tzinfo=timezone.utc)

    if target_sail != current_sail:
        new_penalty_until = now_dt + timedelta(seconds=settings.sail_change_penalty_sim_seconds)
        active_sail = target_sail
    else:
        active_sail = current_sail

    base_bsp = polar.speed_knots(abs_twa, tws_kt)
    eff = sail_efficiency(active_sail, abs_twa, tws_kt)
    bsp = base_bsp * eff

    if new_penalty_until is not None and now_dt < new_penalty_until:
        bsp *= settings.sail_change_penalty_factor

    if is_grounded:
        # Attempt ungrounding at 10% speed (collision module verifies if heading leads off land)
        bsp *= 0.10

    dist_nm = bsp * (max(0.0, dt_sim_seconds) / 3600.0)
    next_lat, next_lon = move_geodesic(lat, lon, heading, dist_nm)

    return StepResult(
        heading=round(heading, 2),
        signed_twa=round(signed_twa, 2),
        abs_twa=round(abs_twa, 2),
        sail=active_sail,
        sail_penalty_until=new_penalty_until,
        speed_kt=round(bsp, 2),
        next_lat=next_lat,
        next_lon=next_lon,
    )
