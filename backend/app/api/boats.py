from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import get_current_user
from app.engine.collisions import coastline_index
from app.engine.physics import compute_signed_twa, heading_from_twa, normalize_angle
from app.engine.polars import polar_registry
from app.engine.projection import compute_projection_24h
from app.models.db_models import Boat, Race, ScheduledOrder, TrackPoint, User
from app.models.schemas import (
    BoatControlUpdate,
    BoatResponse,
    ScheduledOrderCreate,
    ScheduledOrderResponse,
    TrackPointResponse,
)

router = APIRouter(prefix="/api/boats", tags=["boats"])


def _get_owned_boat(db: Session, boat_id: int, user: User) -> Boat:
    boat = db.get(Boat, boat_id)
    if boat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bateau introuvable.")
    if boat.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Ce bateau ne vous appartient pas.")
    return boat


@router.patch("/{boat_id}/control", response_model=BoatResponse)
def update_boat_control(
    boat_id: int,
    payload: BoatControlUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BoatResponse:
    boat = _get_owned_boat(db, boat_id, current_user)
    now = datetime.now(timezone.utc)

    if payload.mode is not None:
        boat.mode = payload.mode

    if payload.target_value is not None:
        if boat.mode == "HDG":
            boat.target_value = round(normalize_angle(payload.target_value), 1)
            boat.heading = boat.target_value
            boat.twa = round(compute_signed_twa(boat.heading, boat.twd), 1)
        else:
            clamped = max(-180.0, min(180.0, float(payload.target_value)))
            boat.target_value = round(clamped, 1)
            boat.twa = boat.target_value
            boat.heading = round(heading_from_twa(boat.twd, clamped), 1)

    if payload.sail_mode is not None:
        boat.sail_mode = payload.sail_mode

    if payload.current_sail is not None and payload.current_sail != boat.current_sail:
        boat.current_sail = payload.current_sail
        boat.sail_penalty_until = now + timedelta(seconds=settings.sail_change_penalty_sim_seconds)

    db.add(boat)
    db.commit()
    db.refresh(boat)
    return BoatResponse.model_validate(boat)


@router.get("/{boat_id}/track", response_model=List[TrackPointResponse])
def get_boat_track(
    boat_id: int,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[TrackPointResponse]:
    boat = db.get(Boat, boat_id)
    if boat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bateau introuvable.")
    tps = db.scalars(
        select(TrackPoint).where(TrackPoint.boat_id == boat.id).order_by(TrackPoint.id.asc()).limit(500)
    ).all()
    return [TrackPointResponse.model_validate(tp) for tp in tps]


@router.get("/{boat_id}/projection")
def get_boat_projection(
    boat_id: int,
    hours: int = 24,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    boat = db.get(Boat, boat_id)
    if boat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bateau introuvable.")
    race = db.get(Race, boat.race_id)
    polar = polar_registry.get(race.boat_class if race else "imoca")

    pending = db.scalars(
        select(ScheduledOrder)
        .where(ScheduledOrder.boat_id == boat.id, ScheduledOrder.executed.is_(False))
        .order_by(ScheduledOrder.id.asc())
    ).all()
    orders_dicts = [
        {
            "order_type": o.order_type,
            "execute_at": o.execute_at,
            "waypoint_lat": o.waypoint_lat,
            "waypoint_lon": o.waypoint_lon,
            "mode": o.mode,
            "target_value": o.target_value,
            "executed": o.executed,
        }
        for o in pending
    ]

    points = compute_projection_24h(
        lat=boat.lat,
        lon=boat.lon,
        mode=boat.mode,
        target_value=boat.target_value,
        sail_mode=boat.sail_mode,
        current_sail=boat.current_sail,
        polar=polar,
        hours=max(3, min(48, hours)),
        step_minutes=30,
        scheduled_orders=orders_dicts,
        collision_checker=coastline_index.segment_hits_land,
    )
    return {"boat_id": boat.id, "hours": hours, "points": points}


@router.get("/{boat_id}/polar")
def get_boat_polar(
    boat_id: int,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    boat = db.get(Boat, boat_id)
    if boat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bateau introuvable.")
    race = db.get(Race, boat.race_id)
    boat_class = race.boat_class if race else "imoca"
    polar = polar_registry.get(boat_class)
    tws = max(4.0, float(boat.tws or 12.0))
    vmg = polar.compute_vmg_targets(tws)
    return {
        "boat_class": boat_class,
        "tws": round(tws, 1),
        "current_twa": round(boat.twa, 1),
        "current_speed": round(boat.speed, 2),
        "curve": polar.polar_curve(tws, step_deg=5),
        "vmg_upwind": {"twa": vmg["upwind"].twa, "bsp": vmg["upwind"].bsp, "vmg": vmg["upwind"].vmg},
        "vmg_downwind": {"twa": vmg["downwind"].twa, "bsp": vmg["downwind"].bsp, "vmg": vmg["downwind"].vmg},
    }


@router.post("/{boat_id}/orders", response_model=ScheduledOrderResponse, status_code=status.HTTP_201_CREATED)
def create_order(
    boat_id: int,
    payload: ScheduledOrderCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ScheduledOrderResponse:
    boat = _get_owned_boat(db, boat_id, current_user)
    if payload.order_type == "TIME" and payload.execute_at is None:
        raise HTTPException(status_code=422, detail="execute_at requis pour un ordre TIME.")
    if payload.order_type == "WAYPOINT" and (payload.waypoint_lat is None or payload.waypoint_lon is None):
        raise HTTPException(status_code=422, detail="waypoint_lat et waypoint_lon requis pour un ordre WAYPOINT.")

    target = (
        round(normalize_angle(payload.target_value), 1)
        if payload.mode == "HDG"
        else round(max(-180.0, min(180.0, payload.target_value)), 1)
    )
    order = ScheduledOrder(
        boat_id=boat.id,
        order_type=payload.order_type,
        execute_at=payload.execute_at,
        waypoint_lat=payload.waypoint_lat,
        waypoint_lon=payload.waypoint_lon,
        mode=payload.mode,
        target_value=target,
        executed=False,
    )
    db.add(order)
    db.commit()
    db.refresh(order)
    return ScheduledOrderResponse.model_validate(order)


@router.delete("/{boat_id}/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_order(
    boat_id: int,
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    boat = _get_owned_boat(db, boat_id, current_user)
    order = db.get(ScheduledOrder, order_id)
    if order is None or order.boat_id != boat.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ordre introuvable.")
    db.delete(order)
    db.commit()
