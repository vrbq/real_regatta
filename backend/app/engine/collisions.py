import json
from pathlib import Path
from typing import List, Optional

from shapely.geometry import LineString, Point, shape
from shapely.geometry.base import BaseGeometry
from shapely.strtree import STRtree

from app.core.config import settings
from app.engine.geodesy import move_geodesic


class CoastlineIndex:
    """Spatial index (STRtree) over land polygons for fast segment-intersection grounding checks."""

    def __init__(self, geojson_path: Optional[Path] = None):
        self.geojson_path = geojson_path or (settings.data_dir / "geo" / "coastlines.geojson")
        self.geometries: List[BaseGeometry] = []
        self._tree: Optional[STRtree] = None
        self._load()

    def _load(self) -> None:
        if not self.geojson_path.exists():
            self.geometries = []
            self._tree = None
            return
        data = json.loads(self.geojson_path.read_text(encoding="utf-8"))
        geoms: List[BaseGeometry] = []
        for feat in data.get("features", []):
            geom = shape(feat["geometry"])
            if not geom.is_empty:
                geoms.append(geom)
        self.geometries = geoms
        self._tree = STRtree(geoms) if geoms else None

    def point_on_land(self, lat: float, lon: float) -> bool:
        if self._tree is None:
            return False
        pt = Point(lon, lat)
        for idx in self._tree.query(pt):
            if self.geometries[int(idx)].contains(pt):
                return True
        return False

    def segment_hits_land(self, lat1: float, lon1: float, lat2: float, lon2: float) -> bool:
        """Return True if segment [(lon1, lat1) -> (lon2, lat2)] intersects any coastal polygon."""
        if self._tree is None:
            return False
        if abs(lat1 - lat2) < 1e-9 and abs(lon1 - lon2) < 1e-9:
            return self.point_on_land(lat1, lon1)

        # Handle antimeridian wrap cleanly by checking endpoint if jump > 180 deg
        if abs(lon2 - lon1) > 180.0:
            return self.point_on_land(lat2, lon2)

        seg = LineString([(lon1, lat1), (lon2, lat2)])
        for idx in self._tree.query(seg):
            if self.geometries[int(idx)].intersects(seg):
                return True
        return False

    def can_unground(self, lat: float, lon: float, heading_deg: float, probe_nm: float = 1.5) -> bool:
        """Check whether heading_deg leads the boat away from land into open water."""
        nlat, nlon = move_geodesic(lat, lon, heading_deg, probe_nm)
        return not self.point_on_land(nlat, nlon) and not self.segment_hits_land(lat, lon, nlat, nlon)


coastline_index = CoastlineIndex()
