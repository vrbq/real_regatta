from datetime import datetime, timezone

from app.engine.bots import compute_bot_heading
from app.engine.collisions import coastline_index
from app.engine.physics import compute_signed_twa
from app.engine.polars import polar_registry
from app.engine.routing import check_checkpoint_crossed, compute_dtf_nm, rank_boats


def test_segment_collision_detects_ouessant_island():
    # Segment crossing right through Ouessant island (-5.14..-5.03, 48.44..48.49)
    assert coastline_index.segment_hits_land(48.40, -5.08, 48.55, -5.08) is True
    # Open ocean segment well west of Brittany should be clear
    assert coastline_index.segment_hits_land(48.00, -7.50, 48.50, -7.50) is False


def test_ungrounding_heading_away_from_brittany():
    # Point 0.4 NM off west coast of Brittany at (-4.76, 48.35): heading West (270°) is clear
    assert coastline_index.can_unground(48.35, -4.76, 270.0) is True
    # Heading East (90°) goes straight into Brittany land (-4.75)
    assert coastline_index.can_unground(48.35, -4.76, 90.0) is False


def test_checkpoint_crossing_and_dtf_and_ranking():
    checkpoints = [
        {"name": "Gate 1", "lat": 48.5, "lon": -6.0, "radius_nm": 5.0, "line": [[-6.2, 48.5], [-5.8, 48.5]]},
        {"name": "Finish", "lat": 49.5, "lon": -6.0, "radius_nm": 5.0, "line": [[-6.2, 49.5], [-5.8, 49.5]]},
    ]
    # Segment crossing Gate 1 line from south to north
    assert check_checkpoint_crossed(48.4, -6.0, 48.6, -6.0, checkpoints[0]) is True
    assert check_checkpoint_crossed(48.1, -6.0, 48.2, -6.0, checkpoints[0]) is False

    dtf = compute_dtf_nm(48.0, -6.0, checkpoints, 0)
    assert 85.0 < dtf < 95.0  # ~1.5 degrees lat = ~90 NM

    class DummyBoat:
        def __init__(self, name, idx, dtf_nm, finish_time=None):
            self.name = name
            self.next_checkpoint_idx = idx
            self.dtf_nm = dtf_nm
            self.finish_time = finish_time

    t1 = datetime(2026, 6, 1, 10, 0, tzinfo=timezone.utc)
    t2 = datetime(2026, 6, 1, 11, 0, tzinfo=timezone.utc)
    ordered = rank_boats([
        DummyBoat("C", 0, 50.0),
        DummyBoat("B", 1, 20.0),
        DummyBoat("Fin2", 2, 0.0, t2),
        DummyBoat("Fin1", 2, 0.0, t1),
    ])
    assert [b.name for b in ordered] == ["Fin1", "Fin2", "B", "C"]


def test_bot_avoids_no_go_zone():
    imoca = polar_registry.get("imoca")
    # Target is due North (0°), wind is from North (0°) -> dead upwind!
    hdg = compute_bot_heading(
        lat=47.0,
        lon=-8.0,
        target_lat=49.0,
        target_lon=-8.0,
        twd_deg=0.0,
        tws_kt=15.0,
        polar=imoca,
        current_heading=30.0,
        coastlines=coastline_index,
    )
    twa = abs(compute_signed_twa(hdg, 0.0))
    assert twa >= 35.0  # Must tack at optimal upwind VMG, not point straight into wind
