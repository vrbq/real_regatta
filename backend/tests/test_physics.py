from datetime import datetime, timedelta, timezone
import math

from app.engine.geodesy import geodesic_bearing_deg, geodesic_distance_nm, move_geodesic
from app.engine.physics import (
    best_sail_for,
    compute_boat_step,
    compute_signed_twa,
    heading_from_twa,
)
from app.engine.polars import polar_registry


def test_geodesy_move_and_inverse():
    # Move 60 NM due North from equator -> ~1 degree latitude
    lat2, lon2 = move_geodesic(0.0, 0.0, 0.0, 60.0)
    assert math.isclose(lat2, 1.0, abs_tol=0.02)
    assert math.isclose(lon2, 0.0, abs_tol=1e-4)

    dist = geodesic_distance_nm(0.0, 0.0, lat2, lon2)
    assert math.isclose(dist, 60.0, abs_tol=0.05)

    brg = geodesic_bearing_deg(48.0, -4.5, 49.0, -4.5)
    assert math.isclose(brg, 0.0, abs_tol=0.1)


def test_twa_and_heading_roundtrip():
    # Wind from North (0°), heading 45° -> TWA = -45° (port tack)
    twa = compute_signed_twa(45.0, 0.0)
    assert math.isclose(twa, -45.0, abs_tol=1e-6)
    assert math.isclose(heading_from_twa(0.0, twa), 45.0, abs_tol=1e-6)

    # Wind from 350°, heading 10° -> wind from 20° left of bow => -20°
    twa2 = compute_signed_twa(10.0, 350.0)
    assert math.isclose(twa2, -20.0, abs_tol=1e-6)
    assert math.isclose(heading_from_twa(350.0, twa2), 10.0, abs_tol=1e-6)


def test_polars_imoca_and_class40_and_nogo():
    imoca = polar_registry.get("imoca")
    class40 = polar_registry.get("class40")

    # IMOCA should be faster than Class40 reaching in 20kt
    spd_imoca = imoca.speed_knots(90.0, 20.0)
    spd_c40 = class40.speed_knots(90.0, 20.0)
    assert spd_imoca > spd_c40 > 10.0

    # No-go zone (head to wind TWA=10°) should be heavily penalized
    spd_nogo = imoca.speed_knots(10.0, 20.0)
    spd_beat = imoca.speed_knots(45.0, 20.0)
    assert spd_nogo < 0.25 * spd_beat

    # VMG targets should find sensible upwind (~40-55°) and downwind (~130-155°) angles
    vmg = imoca.compute_vmg_targets(16.0)
    assert 35.0 <= vmg["upwind"].twa <= 60.0
    assert 125.0 <= vmg["downwind"].twa <= 165.0
    assert vmg["upwind"].vmg > 0
    assert vmg["downwind"].vmg > 0


def test_sail_change_penalty():
    imoca = polar_registry.get("imoca")
    now = datetime(2026, 6, 1, 12, 0, 0, tzinfo=timezone.utc)

    # Optimal sail at TWA=150°, TWS=15kt is SPI. Starting with JIB triggers sail change penalty.
    assert best_sail_for(150.0, 15.0) == "SPI"

    step_change = compute_boat_step(
        lat=48.0,
        lon=-4.5,
        mode="TWA",
        target_value=150.0,
        sail_mode="AUTO",
        current_sail="JIB",
        sail_penalty_until=None,
        tws_kt=15.0,
        twd_deg=0.0,
        polar=imoca,
        dt_sim_seconds=60.0,
        now=now,
    )
    assert step_change.sail == "SPI"
    assert step_change.sail_penalty_until == now + timedelta(seconds=300)

    # Same step after penalty expired should be ~30% faster (1 / 0.70)
    step_normal = compute_boat_step(
        lat=48.0,
        lon=-4.5,
        mode="TWA",
        target_value=150.0,
        sail_mode="AUTO",
        current_sail="SPI",
        sail_penalty_until=step_change.sail_penalty_until,
        tws_kt=15.0,
        twd_deg=0.0,
        polar=imoca,
        dt_sim_seconds=60.0,
        now=now + timedelta(seconds=301),
    )
    assert math.isclose(step_change.speed_kt / step_normal.speed_kt, 0.70, abs_tol=0.02)
