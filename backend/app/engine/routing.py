import json
from typing import Any, Dict, List

from shapely.geometry import LineString

from app.engine.geodesy import geodesic_distance_nm


def parse_checkpoints(checkpoints_geojson: str) -> List[Dict[str, Any]]:
    data = json.loads(checkpoints_geojson)
    if isinstance(data, dict) and "checkpoints" in data:
        return list(data["checkpoints"])
    if isinstance(data, list):
        return data
    return []


def check_checkpoint_crossed(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
    checkpoint: Dict[str, Any],
) -> bool:
    """Return True if boat segment crossed checkpoint gate line or entered checkpoint radius."""
    cp_lat = float(checkpoint["lat"])
    cp_lon = float(checkpoint["lon"])
    radius_nm = float(checkpoint.get("radius_nm", 8.0))

    if geodesic_distance_nm(lat2, lon2, cp_lat, cp_lon) <= radius_nm:
        return True

    gate_line = checkpoint.get("line")
    if gate_line and len(gate_line) == 2 and abs(lon2 - lon1) <= 180.0:
        boat_seg = LineString([(lon1, lat1), (lon2, lat2)])
        cp_seg = LineString([(gate_line[0][0], gate_line[0][1]), (gate_line[1][0], gate_line[1][1])])
        if boat_seg.intersects(cp_seg):
            return True

    return False


def compute_dtf_nm(
    lat: float,
    lon: float,
    checkpoints: List[Dict[str, Any]],
    next_checkpoint_idx: int,
) -> float:
    """Compute remaining great-circle Distance To Finish (NM) through remaining checkpoints."""
    if not checkpoints or next_checkpoint_idx >= len(checkpoints):
        return 0.0

    total = 0.0
    cur_lat, cur_lon = lat, lon
    for cp in checkpoints[next_checkpoint_idx:]:
        cp_lat = float(cp["lat"])
        cp_lon = float(cp["lon"])
        total += geodesic_distance_nm(cur_lat, cur_lon, cp_lat, cp_lon)
        cur_lat, cur_lon = cp_lat, cp_lon
    return round(total, 2)


def rank_boats(boats: list) -> list:
    """Sort boats: finished first (earliest finish_time), then highest checkpoint idx, then lowest DTF."""
    def sort_key(b):
        if b.finish_time is not None:
            return (0, b.finish_time.timestamp(), 0, 0.0)
        return (1, 0.0, -int(b.next_checkpoint_idx), float(b.dtf_nm))

    return sorted(boats, key=sort_key)
