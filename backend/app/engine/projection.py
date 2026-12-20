from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Optional

from app.engine.geodesy import geodesic_distance_nm
from app.engine.physics import compute_boat_step
from app.engine.polars import PolarTable
from app.weather.gfs_client import weather_service


def compute_projection_24h(
    lat: float,
    lon: float,
    mode: str,
    target_value: float,
    sail_mode: str,
    current_sail: str,
    polar: PolarTable,
    start_time: Optional[datetime] = None,
    hours: int = 24,
    step_minutes: int = 30,
    scheduled_orders: Optional[List[Dict[str, Any]]] = None,
    collision_checker: Optional[Callable[[float, float, float, float], bool]] = None,
) -> List[Dict[str, Any]]:
    """Project boat trajectory forward for `hours` using forecast wind and pending scheduled orders."""
    cur_time = start_time or datetime.now(timezone.utc)
    if cur_time.tzinfo is None:
        cur_time = cur_time.replace(tzinfo=timezone.utc)

    cur_lat = lat
    cur_lon = lon
    cur_mode = mode
    cur_target = target_value
    cur_sail = current_sail
    penalty_until: Optional[datetime] = None

    pending = [dict(o) for o in (scheduled_orders or []) if not o.get("executed", False)]

    points: List[Dict[str, Any]] = [
        {
            "timestamp": cur_time.isoformat(),
            "offset_hours": 0.0,
            "lat": round(cur_lat, 5),
            "lon": round(cur_lon, 5),
            "speed": 0.0,
            "heading": round(cur_target, 1) if cur_mode == "HDG" else 0.0,
            "grounded": False,
        }
    ]

    steps = int((hours * 60) / step_minutes)
    dt_sim = float(step_minutes * 60)

    for s in range(1, steps + 1):
        # Evaluate pending scheduled orders
        for order in pending:
            if order.get("_done"):
                continue
            otype = order.get("order_type")
            if otype == "TIME" and order.get("execute_at"):
                exec_dt = order["execute_at"]
                if isinstance(exec_dt, str):
                    exec_dt = datetime.fromisoformat(exec_dt)
                if exec_dt.tzinfo is None:
                    exec_dt = exec_dt.replace(tzinfo=timezone.utc)
                if cur_time >= exec_dt:
                    cur_mode = order["mode"]
                    cur_target = float(order["target_value"])
                    order["_done"] = True
            elif otype == "WAYPOINT" and order.get("waypoint_lat") is not None and order.get("waypoint_lon") is not None:
                dist = geodesic_distance_nm(cur_lat, cur_lon, float(order["waypoint_lat"]), float(order["waypoint_lon"]))
                if dist <= 3.0:
                    cur_mode = order["mode"]
                    cur_target = float(order["target_value"])
                    order["_done"] = True

        wind = weather_service.get_wind_at(cur_lat, cur_lon, cur_time.timestamp())
        res = compute_boat_step(
            lat=cur_lat,
            lon=cur_lon,
            mode=cur_mode,
            target_value=cur_target,
            sail_mode=sail_mode,
            current_sail=cur_sail,
            sail_penalty_until=penalty_until,
            tws_kt=wind["tws"],
            twd_deg=wind["twd"],
            polar=polar,
            dt_sim_seconds=dt_sim,
            now=cur_time,
        )

        grounded = False
        if collision_checker and collision_checker(cur_lat, cur_lon, res.next_lat, res.next_lon):
            grounded = True
        else:
            cur_lat = res.next_lat
            cur_lon = res.next_lon

        cur_sail = res.sail
        penalty_until = res.sail_penalty_until
        cur_time = cur_time + timedelta(seconds=dt_sim)

        points.append(
            {
                "timestamp": cur_time.isoformat(),
                "offset_hours": round((s * step_minutes) / 60.0, 2),
                "lat": round(cur_lat, 5),
                "lon": round(cur_lon, 5),
                "speed": 0.0 if grounded else res.speed_kt,
                "heading": res.heading,
                "grounded": grounded,
            }
        )
        if grounded:
            break

    return points
