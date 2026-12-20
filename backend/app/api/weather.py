from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Query

from app.weather.gfs_client import weather_service

router = APIRouter(prefix="/api/weather", tags=["weather"])


@router.get("/point")
def get_weather_point(
    lat: float = Query(..., ge=-85.0, le=85.0),
    lon: float = Query(..., ge=-180.0, le=180.0),
    offset_hours: float = Query(0.0, ge=0.0, le=120.0),
    timestamp: Optional[float] = Query(None),
):
    ts = timestamp if timestamp is not None else datetime.now(timezone.utc).timestamp() + offset_hours * 3600.0
    return weather_service.get_wind_at(lat, lon, ts)


@router.get("/grid")
def get_weather_grid(
    min_lat: float = Query(42.0, ge=-85.0, le=85.0),
    max_lat: float = Query(53.0, ge=-85.0, le=85.0),
    min_lon: float = Query(-12.0, ge=-180.0, le=180.0),
    max_lon: float = Query(4.0, ge=-180.0, le=180.0),
    offset_hours: float = Query(0.0, ge=0.0, le=120.0),
    nx: int = Query(24, ge=4, le=48),
    ny: int = Query(18, ge=4, le=36),
):
    return weather_service.get_viewport_grid(
        min_lat=min_lat,
        max_lat=max_lat,
        min_lon=min_lon,
        max_lon=max_lon,
        offset_hours=offset_hours,
        nx=nx,
        ny=ny,
    )
