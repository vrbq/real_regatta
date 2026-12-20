import math
import numpy as np
from fastapi.testclient import TestClient

from app.weather.gfs_client import generate_synthetic_grid
from app.weather.interpolation import WindGrid, interpolate_wind, uv_to_wind, wind_to_uv


def test_wind_uv_roundtrip():
    for tws in [5.0, 12.5, 25.0]:
        for twd in [0.0, 45.0, 90.0, 180.0, 270.0, 359.0]:
            u, v = wind_to_uv(tws, twd)
            out_tws, out_twd = uv_to_wind(u, v)
            assert math.isclose(out_tws, tws, abs_tol=1e-6)
            diff = abs((out_twd - twd + 180.0) % 360.0 - 180.0)
            assert diff < 1e-6


def test_uv_interpolation_wraparound_359_to_1():
    """Midpoint between 359° and 1° MUST be 0° (North), NOT 180° (South)!"""
    u0, v0 = wind_to_uv(20.0, 359.0)
    u1, v1 = wind_to_uv(20.0, 1.0)
    grid = WindGrid(
        source="test",
        fetched_at="2026-01-01T00:00:00+00:00",
        times=np.array([0.0, 10800.0]),
        lats=np.array([45.0, 46.0]),
        lons=np.array([-5.0, -4.0]),
        u=np.array([
            [[u0, u1], [u0, u1]],
            [[u0, u1], [u0, u1]],
        ]),
        v=np.array([
            [[v0, v1], [v0, v1]],
            [[v0, v1], [v0, v1]],
        ]),
    )
    tws, twd, _u, _v = interpolate_wind(grid, 45.5, -4.5, 5400.0)
    assert math.isclose(tws, 20.0 * math.cos(math.radians(1.0)), abs_tol=1e-3)
    # TWD should be 0° (or 360°)
    angular_err = abs((twd + 180.0) % 360.0 - 180.0)
    assert angular_err < 1e-3


def test_temporal_interpolation():
    u0, v0 = wind_to_uv(10.0, 90.0)   # East wind
    u1, v1 = wind_to_uv(20.0, 90.0)   # Stronger East wind 3h later
    grid = WindGrid(
        source="test",
        fetched_at="2026-01-01T00:00:00+00:00",
        times=np.array([0.0, 10800.0]),
        lats=np.array([48.0]),
        lons=np.array([-4.0]),
        u=np.array([[[u0]], [[u1]]]),
        v=np.array([[[v0]], [[v1]]]),
    )
    tws, twd, _u, _v = interpolate_wind(grid, 48.0, -4.0, 5400.0)
    assert math.isclose(tws, 15.0, abs_tol=1e-4)
    assert math.isclose(twd, 90.0, abs_tol=1e-4)


def test_synthetic_grid_and_weather_endpoints(client: TestClient):
    grid = generate_synthetic_grid(min_lat=45.0, max_lat=50.0, min_lon=-6.0, max_lon=0.0, step_deg=1.0)
    assert grid.u.shape[0] == 41  # 0h to 120h every 3h

    p = client.get("/api/weather/point", params={"lat": 48.0, "lon": -4.5, "offset_hours": 6})
    assert p.status_code == 200
    pb = p.json()
    assert 0.0 <= pb["twd"] < 360.0
    assert pb["tws"] >= 0.0

    g = client.get(
        "/api/weather/grid",
        params={"min_lat": 45.0, "max_lat": 50.0, "min_lon": -6.0, "max_lon": 0.0, "offset_hours": 12, "nx": 8, "ny": 6},
    )
    assert g.status_code == 200
    gb = g.json()
    assert gb["nx"] == 8 and gb["ny"] == 6
    assert len(gb["u"]) == 6 and len(gb["u"][0]) == 8
