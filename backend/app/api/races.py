from datetime import datetime, timezone
import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import get_current_user
from app.engine.routing import compute_dtf_nm, parse_checkpoints, rank_boats
from app.models.db_models import Boat, Race, ScheduledOrder, TrackPoint, User
from app.models.schemas import (
    BoatResponse,
    RaceDetailResponse,
    RaceSummary,
    ScheduledOrderResponse,
    TimeScaleUpdate,
    TrackPointResponse,
)
from app.weather.gfs_client import weather_service

router = APIRouter(prefix="/api/races", tags=["races"])


@router.get("", response_model=List[RaceSummary])
def list_races(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[RaceSummary]:
    races = db.scalars(select(Race).order_by(Race.id.asc())).all()
    summaries: List[RaceSummary] = []
    for race in races:
        boats = db.scalars(select(Boat).where(Boat.race_id == race.id)).all()
        user_boat = next((b for b in boats if b.user_id == current_user.id), None)
        summaries.append(
            RaceSummary(
                id=race.id,
                slug=race.slug,
                name=race.name,
                description=race.description,
                boat_class=race.boat_class,
                time_scale=race.time_scale,
                status=race.status,
                boat_count=len(boats),
                joined=user_boat is not None,
                user_boat_id=user_boat.id if user_boat else None,
            )
        )
    return summaries


@router.get("/{race_id}", response_model=RaceDetailResponse)
def get_race_detail(
    race_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RaceDetailResponse:
    race = db.get(Race, race_id)
    if race is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course introuvable.")

    # Persist last visited race for cross-device continuity
    if current_user.last_race_id != race.id:
        current_user.last_race_id = race.id
        db.add(current_user)
        db.commit()

    cp_payload = json.loads(race.checkpoints_geojson)
    checkpoints = cp_payload.get("checkpoints", [])
    start = cp_payload.get("start", {"lat": 48.0, "lon": -4.5, "heading": 240.0})
    bounds = json.loads(race.bounds_geojson)

    boats = db.scalars(select(Boat).where(Boat.race_id == race.id)).all()
    ranked = rank_boats(boats)
    fleet_resp: List[BoatResponse] = []
    my_boat_obj = None
    my_boat_resp = None

    for idx, b in enumerate(ranked, start=1):
        br = BoatResponse.model_validate(b)
        br.rank = idx
        fleet_resp.append(br)
        if b.user_id == current_user.id:
            my_boat_obj = b
            my_boat_resp = br

    my_track: List[TrackPointResponse] = []
    my_orders: List[ScheduledOrderResponse] = []
    if my_boat_obj is not None:
        tps = db.scalars(
            select(TrackPoint)
            .where(TrackPoint.boat_id == my_boat_obj.id)
            .order_by(TrackPoint.id.asc())
            .limit(400)
        ).all()
        my_track = [TrackPointResponse.model_validate(tp) for tp in tps]

        ords = db.scalars(
            select(ScheduledOrder)
            .where(ScheduledOrder.boat_id == my_boat_obj.id)
            .order_by(ScheduledOrder.executed.asc(), ScheduledOrder.id.asc())
        ).all()
        my_orders = [ScheduledOrderResponse.model_validate(o) for o in ords]

    return RaceDetailResponse(
        id=race.id,
        slug=race.slug,
        name=race.name,
        description=race.description,
        boat_class=race.boat_class,
        time_scale=race.time_scale,
        status=race.status,
        bounds=bounds,
        start=start,
        checkpoints=checkpoints,
        fleet=fleet_resp,
        my_boat=my_boat_resp,
        my_track=my_track,
        my_orders=my_orders,
    )


@router.post("/{race_id}/join", response_model=BoatResponse, status_code=status.HTTP_201_CREATED)
def join_race(
    race_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BoatResponse:
    race = db.get(Race, race_id)
    if race is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course introuvable.")

    existing = db.scalar(
        select(Boat).where(Boat.race_id == race.id, Boat.user_id == current_user.id)
    )
    current_user.last_race_id = race.id
    db.add(current_user)

    if existing is not None:
        db.commit()
        return BoatResponse.model_validate(existing)

    cp_payload = json.loads(race.checkpoints_geojson)
    start = cp_payload.get("start", {"lat": 48.0, "lon": -4.5, "heading": 240.0})
    checkpoints = parse_checkpoints(race.checkpoints_geojson)
    now = datetime.now(timezone.utc)
    lat = float(start["lat"])
    lon = float(start["lon"])
    hdg = float(start.get("heading", 240.0))
    wind = weather_service.get_wind_at(lat, lon, now.timestamp())
    dtf = compute_dtf_nm(lat, lon, checkpoints, 0)

    boat = Boat(
        user_id=current_user.id,
        is_bot=False,
        race_id=race.id,
        name=current_user.username,
        lat=lat,
        lon=lon,
        heading=hdg,
        mode="HDG",
        target_value=hdg,
        sail_mode="AUTO",
        current_sail="JIB",
        speed=0.0,
        tws=float(wind["tws"]),
        twd=float(wind["twd"]),
        twa=0.0,
        is_grounded=False,
        next_checkpoint_idx=0,
        dtf_nm=dtf,
        last_update=now,
    )
    db.add(boat)
    db.flush()
    db.add(
        TrackPoint(
            boat_id=boat.id,
            timestamp=now,
            lat=lat,
            lon=lon,
            speed=0.0,
            tws=float(wind["tws"]),
            twa=0.0,
            heading=hdg,
        )
    )
    db.commit()
    db.refresh(boat)
    return BoatResponse.model_validate(boat)


@router.patch("/{race_id}/time-scale")
def update_time_scale(
    race_id: int,
    payload: TimeScaleUpdate,
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    race = db.get(Race, race_id)
    if race is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course introuvable.")
    race.time_scale = payload.time_scale
    db.add(race)
    db.commit()
    return {"id": race.id, "time_scale": race.time_scale}
