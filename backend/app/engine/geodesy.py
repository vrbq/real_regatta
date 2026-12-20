from typing import Tuple

from pyproj import Geod

WGS84 = Geod(ellps="WGS84")
METERS_PER_NM = 1852.0


def move_geodesic(lat: float, lon: float, heading_deg: float, distance_nm: float) -> Tuple[float, float]:
    """Move from (lat, lon) along heading_deg by distance_nm nautical miles on WGS84 ellipsoid."""
    if distance_nm <= 0.0:
        return lat, lon
    dist_m = distance_nm * METERS_PER_NM
    new_lon, new_lat, _ = WGS84.fwd(lon, lat, heading_deg % 360.0, dist_m)
    # Normalize lon to [-180, 180] and clamp lat to [-85, 85]
    new_lon = ((new_lon + 180.0) % 360.0) - 180.0
    new_lat = max(-85.0, min(85.0, new_lat))
    return float(new_lat), float(new_lon)


def geodesic_distance_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return great-circle / ellipsoidal distance in nautical miles between two points."""
    if abs(lat1 - lat2) < 1e-9 and abs(lon1 - lon2) < 1e-9:
        return 0.0
    _, _, dist_m = WGS84.inv(lon1, lat1, lon2, lat2)
    return float(dist_m / METERS_PER_NM)


def geodesic_bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return initial forward azimuth in [0, 360) from (lat1, lon1) to (lat2, lon2)."""
    if abs(lat1 - lat2) < 1e-9 and abs(lon1 - lon2) < 1e-9:
        return 0.0
    az12, _, _ = WGS84.inv(lon1, lat1, lon2, lat2)
    return float((az12 + 360.0) % 360.0)
