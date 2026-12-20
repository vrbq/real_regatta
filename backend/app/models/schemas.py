from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class AuthRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=32, pattern=r"^[a-zA-Z0-9_\-\. ]+$")
    pin: str = Field(..., min_length=4, max_length=64)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    last_race_id: Optional[int] = None
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserResponse


class UpdateLastRaceRequest(BaseModel):
    last_race_id: Optional[int] = None


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    app: str
    db: str
    timestamp: datetime


class RaceSummary(BaseModel):
    id: int
    slug: str
    name: str
    description: str
    boat_class: str
    time_scale: float
    status: str
    boat_count: int
    joined: bool
    user_boat_id: Optional[int] = None


class BoatResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: Optional[int] = None
    is_bot: bool
    race_id: int
    name: str
    lat: float
    lon: float
    heading: float
    mode: str
    target_value: float
    sail_mode: str
    current_sail: str
    sail_penalty_until: Optional[datetime] = None
    speed: float
    tws: float
    twd: float
    twa: float
    is_grounded: bool
    next_checkpoint_idx: int
    dtf_nm: float
    last_update: datetime
    finish_time: Optional[datetime] = None
    rank: Optional[int] = None


class TrackPointResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    timestamp: datetime
    lat: float
    lon: float
    speed: float
    tws: float
    twa: float
    heading: float


class ScheduledOrderCreate(BaseModel):
    order_type: Literal["TIME", "WAYPOINT"]
    execute_at: Optional[datetime] = None
    waypoint_lat: Optional[float] = Field(default=None, ge=-85.0, le=85.0)
    waypoint_lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    mode: Literal["HDG", "TWA"]
    target_value: float


class ScheduledOrderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    boat_id: int
    order_type: str
    execute_at: Optional[datetime] = None
    waypoint_lat: Optional[float] = None
    waypoint_lon: Optional[float] = None
    mode: str
    target_value: float
    executed: bool
    created_at: datetime


class BoatControlUpdate(BaseModel):
    mode: Optional[Literal["HDG", "TWA"]] = None
    target_value: Optional[float] = None
    sail_mode: Optional[Literal["AUTO", "MANUAL"]] = None
    current_sail: Optional[Literal["JIB", "LIGHT_JIB", "CODE_0", "GENNAKER", "SPI"]] = None


class TimeScaleUpdate(BaseModel):
    time_scale: float = Field(..., ge=1.0, le=300.0)


class RaceDetailResponse(BaseModel):
    id: int
    slug: str
    name: str
    description: str
    boat_class: str
    time_scale: float
    status: str
    bounds: Dict[str, Any]
    start: Dict[str, Any]
    checkpoints: List[Dict[str, Any]]
    fleet: List[BoatResponse]
    my_boat: Optional[BoatResponse] = None
    my_track: List[TrackPointResponse] = []
    my_orders: List[ScheduledOrderResponse] = []
