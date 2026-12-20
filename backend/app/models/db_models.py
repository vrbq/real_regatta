from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(64), nullable=False)
    username_lower: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    pin_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    last_race_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("races.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    boats: Mapped[list["Boat"]] = relationship("Boat", back_populates="user")


class Race(Base):
    __tablename__ = "races"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    time_scale: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    boat_class: Mapped[str] = mapped_column(String(32), default="imoca", nullable=False)
    bounds_geojson: Mapped[str] = mapped_column(Text, nullable=False)
    checkpoints_geojson: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)

    boats: Mapped[list["Boat"]] = relationship("Boat", back_populates="race", cascade="all, delete-orphan")


class Boat(Base):
    __tablename__ = "boats"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    is_bot: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    race_id: Mapped[int] = mapped_column(Integer, ForeignKey("races.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    heading: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    mode: Mapped[str] = mapped_column(String(8), default="HDG", nullable=False)  # HDG | TWA
    target_value: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    sail_mode: Mapped[str] = mapped_column(String(8), default="AUTO", nullable=False)  # AUTO | MANUAL
    current_sail: Mapped[str] = mapped_column(String(32), default="JIB", nullable=False)
    sail_penalty_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    speed: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    tws: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    twd: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    twa: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    is_grounded: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    next_checkpoint_idx: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    dtf_nm: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    last_update: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    finish_time: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[Optional["User"]] = relationship("User", back_populates="boats")
    race: Mapped["Race"] = relationship("Race", back_populates="boats")
    track_points: Mapped[list["TrackPoint"]] = relationship(
        "TrackPoint", back_populates="boat", cascade="all, delete-orphan"
    )
    orders: Mapped[list["ScheduledOrder"]] = relationship(
        "ScheduledOrder", back_populates="boat", cascade="all, delete-orphan"
    )


class TrackPoint(Base):
    __tablename__ = "track_points"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    boat_id: Mapped[int] = mapped_column(Integer, ForeignKey("boats.id", ondelete="CASCADE"), nullable=False, index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    speed: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    tws: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    twa: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    heading: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    boat: Mapped["Boat"] = relationship("Boat", back_populates="track_points")


class ScheduledOrder(Base):
    __tablename__ = "scheduled_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    boat_id: Mapped[int] = mapped_column(Integer, ForeignKey("boats.id", ondelete="CASCADE"), nullable=False, index=True)
    order_type: Mapped[str] = mapped_column(String(16), nullable=False)  # TIME | WAYPOINT
    execute_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    waypoint_lat: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    waypoint_lon: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    mode: Mapped[str] = mapped_column(String(8), nullable=False)  # HDG | TWA
    target_value: Mapped[float] = mapped_column(Float, nullable=False)
    executed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    boat: Mapped["Boat"] = relationship("Boat", back_populates="orders")
