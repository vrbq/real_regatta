from typing import Optional

from app.engine.collisions import CoastlineIndex
from app.engine.geodesy import geodesic_bearing_deg, move_geodesic
from app.engine.physics import compute_signed_twa, heading_from_twa, normalize_angle
from app.engine.polars import PolarTable


def compute_bot_heading(
    lat: float,
    lon: float,
    target_lat: float,
    target_lon: float,
    twd_deg: float,
    tws_kt: float,
    polar: PolarTable,
    current_heading: float,
    coastlines: Optional[CoastlineIndex] = None,
) -> float:
    """Choose an intelligent VMG-aware heading toward target while avoiding no-go zone and coastlines."""
    direct_brg = geodesic_bearing_deg(lat, lon, target_lat, target_lon)
    direct_twa = compute_signed_twa(direct_brg, twd_deg)
    abs_twa = abs(direct_twa)

    vmg = polar.compute_vmg_targets(max(tws_kt, 6.0))
    up_twa = vmg["upwind"].twa
    down_twa = vmg["downwind"].twa

    if abs_twa < up_twa:
        # Target is in the no-go zone: tack at optimal upwind VMG angle.
        # Prefer the tack closer to current heading (hysteresis) unless far off-axis.
        hdg_stbd = heading_from_twa(twd_deg, up_twa)
        hdg_port = heading_from_twa(twd_deg, -up_twa)
        diff_stbd = abs((hdg_stbd - current_heading + 180.0) % 360.0 - 180.0)
        diff_port = abs((hdg_port - current_heading + 180.0) % 360.0 - 180.0)
        desired = hdg_stbd if diff_stbd <= diff_port else hdg_port
    elif abs_twa > down_twa + 10.0:
        # Target is dead downwind: gybe at optimal downwind VMG angle
        hdg_stbd = heading_from_twa(twd_deg, down_twa)
        hdg_port = heading_from_twa(twd_deg, -down_twa)
        diff_stbd = abs((hdg_stbd - current_heading + 180.0) % 360.0 - 180.0)
        diff_port = abs((hdg_port - current_heading + 180.0) % 360.0 - 180.0)
        desired = hdg_stbd if diff_stbd <= diff_port else hdg_port
    else:
        desired = direct_brg

    # Simple coastal obstacle avoidance lookahead (12 NM)
    if coastlines is not None:
        for delta in (0.0, 25.0, -25.0, 50.0, -50.0, 85.0, -85.0, 120.0, -120.0, 180.0):
            cand = normalize_angle(desired + delta)
            p_lat, p_lon = move_geodesic(lat, lon, cand, 12.0)
            if not coastlines.segment_hits_land(lat, lon, p_lat, p_lon):
                return round(cand, 1)

    return round(desired, 1)
