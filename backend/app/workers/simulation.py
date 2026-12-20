import asyncio
from datetime import datetime, timezone
import logging
from typing import Optional

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import SessionLocal
from app.engine.bots import compute_bot_heading
from app.engine.collisions import coastline_index
from app.engine.geodesy import geodesic_distance_nm
from app.engine.physics import compute_boat_step
from app.engine.polars import polar_registry
from app.engine.routing import check_checkpoint_crossed, compute_dtf_nm, parse_checkpoints
from app.models.db_models import Boat, Race, ScheduledOrder, TrackPoint
from app.weather.gfs_client import weather_service

logger = logging.getLogger(__name__)


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def tick_boat(
    db: Session,
    boat: Boat,
    race: Race,
    checkpoints: list,
    now: datetime,
    override_dt_sim_seconds: Optional[float] = None,
) -> None:
    """Advance a single boat by one simulation tick."""
    if boat.finish_time is not None:
        return

    now_utc = _ensure_utc(now)
    last_upd = _ensure_utc(boat.last_update)

    if override_dt_sim_seconds is not None:
        dt_sim = max(0.0, float(override_dt_sim_seconds))
    else:
        real_dt = max(0.0, (now_utc - last_upd).total_seconds())
        dt_sim = min(real_dt * float(race.time_scale), 1800.0)

    if dt_sim <= 0.0:
        return

    polar = polar_registry.get(race.boat_class)

    # 1. Evaluate pending scheduled orders (human boats)
    if not boat.is_bot:
        pending_orders = db.scalars(
            select(ScheduledOrder)
            .where(ScheduledOrder.boat_id == boat.id, ScheduledOrder.executed.is_(False))
            .order_by(ScheduledOrder.id.asc())
        ).all()
        for order in pending_orders:
            triggered = False
            if order.order_type == "TIME" and order.execute_at is not None:
                if now_utc >= _ensure_utc(order.execute_at):
                    triggered = True
            elif (
                order.order_type == "WAYPOINT"
                and order.waypoint_lat is not None
                and order.waypoint_lon is not None
            ):
                dist = geodesic_distance_nm(boat.lat, boat.lon, order.waypoint_lat, order.waypoint_lon)
                if dist <= 3.0:
                    triggered = True
            if triggered:
                boat.mode = order.mode
                boat.target_value = order.target_value
                order.executed = True

    # 2. Sample weather at boat position
    wind = weather_service.get_wind_at(boat.lat, boat.lon, now_utc.timestamp())
    tws = float(wind["tws"])
    twd = float(wind["twd"])

    # 3. Bot navigation decision
    if boat.is_bot and checkpoints and boat.next_checkpoint_idx < len(checkpoints):
        cp = checkpoints[boat.next_checkpoint_idx]
        bot_hdg = compute_bot_heading(
            lat=boat.lat,
            lon=boat.lon,
            target_lat=float(cp["lat"]),
            target_lon=float(cp["lon"]),
            twd_deg=twd,
            tws_kt=tws,
            polar=polar,
            current_heading=boat.heading,
            coastlines=coastline_index,
        )
        boat.mode = "HDG"
        boat.target_value = bot_hdg

    # 4. Physics step
    step = compute_boat_step(
        lat=boat.lat,
        lon=boat.lon,
        mode=boat.mode,
        target_value=boat.target_value,
        sail_mode=boat.sail_mode,
        current_sail=boat.current_sail,
        sail_penalty_until=boat.sail_penalty_until,
        tws_kt=tws,
        twd_deg=twd,
        polar=polar,
        dt_sim_seconds=dt_sim,
        now=now_utc,
        is_grounded=boat.is_grounded,
    )

    prev_lat, prev_lon = boat.lat, boat.lon
    boat.heading = step.heading
    boat.twa = step.signed_twa
    boat.tws = tws
    boat.twd = twd
    boat.current_sail = step.sail
    boat.sail_penalty_until = step.sail_penalty_until

    # 5. Coastline segment collision & ungrounding check
    if boat.is_grounded:
        if coastline_index.can_unground(prev_lat, prev_lon, step.heading):
            boat.lat = step.next_lat
            boat.lon = step.next_lon
            boat.speed = step.speed_kt
            if not coastline_index.point_on_land(boat.lat, boat.lon):
                boat.is_grounded = False
        else:
            boat.speed = 0.0
    else:
        if coastline_index.segment_hits_land(prev_lat, prev_lon, step.next_lat, step.next_lon):
            boat.is_grounded = True
            boat.speed = 0.0
        else:
            boat.lat = step.next_lat
            boat.lon = step.next_lon
            boat.speed = step.speed_kt

    # 6. Checkpoints & finish detection
    if checkpoints and boat.next_checkpoint_idx < len(checkpoints):
        cp = checkpoints[boat.next_checkpoint_idx]
        if check_checkpoint_crossed(prev_lat, prev_lon, boat.lat, boat.lon, cp):
            boat.next_checkpoint_idx += 1
            if boat.next_checkpoint_idx >= len(checkpoints):
                boat.finish_time = now_utc

    boat.dtf_nm = compute_dtf_nm(boat.lat, boat.lon, checkpoints, boat.next_checkpoint_idx)
    boat.last_update = now_utc

    # 7. Record TrackPoint (throttled to keep SQLite compact)
    last_tp = db.scalar(
        select(TrackPoint)
        .where(TrackPoint.boat_id == boat.id)
        .order_by(desc(TrackPoint.id))
        .limit(1)
    )
    should_record = False
    if last_tp is None:
        should_record = True
    else:
        moved = geodesic_distance_nm(last_tp.lat, last_tp.lon, boat.lat, boat.lon)
        elapsed_real = (now_utc - _ensure_utc(last_tp.timestamp)).total_seconds()
        if moved >= 0.5 or elapsed_real >= 60.0:
            should_record = True

    if should_record:
        db.add(
            TrackPoint(
                boat_id=boat.id,
                timestamp=now_utc,
                lat=boat.lat,
                lon=boat.lon,
                speed=boat.speed,
                tws=boat.tws,
                twa=boat.twa,
                heading=boat.heading,
            )
        )


def tick_all_races(db: Session, now: Optional[datetime] = None) -> int:
    now_utc = _ensure_utc(now or datetime.now(timezone.utc))
    races = db.scalars(select(Race).where(Race.status == "active")).all()
    count = 0
    for race in races:
        checkpoints = parse_checkpoints(race.checkpoints_geojson)
        boats = db.scalars(select(Boat).where(Boat.race_id == race.id)).all()
        for boat in boats:
            tick_boat(db, boat, race, checkpoints, now_utc)
            count += 1
    db.commit()
    return count


async def simulation_loop(stop_event: asyncio.Event) -> None:
    logger.info("Simulation worker started (tick=%.1fs)", settings.sim_tick_seconds)
    while not stop_event.is_set():
        try:
            with SessionLocal() as db:
                tick_all_races(db)
        except Exception:
            logger.exception("Error in simulation tick")
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=settings.sim_tick_seconds)
        except asyncio.TimeoutError:
            pass


async def weather_refresh_loop(stop_event: asyncio.Event) -> None:
    logger.info("Weather refresh worker started (interval=%dh)", settings.weather_refresh_hours)
    while not stop_event.is_set():
        try:
            await asyncio.to_thread(weather_service.get_global_grid)
            await asyncio.to_thread(weather_service.refresh_regional_gfs)
        except Exception:
            logger.exception("Error refreshing weather grids")
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=settings.weather_refresh_hours * 3600)
        except asyncio.TimeoutError:
            pass
