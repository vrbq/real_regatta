from datetime import datetime
from typing import Literal, Optional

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
