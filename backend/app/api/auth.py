from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import create_access_token, get_current_user, hash_pin, verify_pin
from app.models.db_models import Race, User
from app.models.schemas import AuthRequest, AuthResponse, UpdateLastRaceRequest, UserResponse

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: AuthRequest, db: Session = Depends(get_db)) -> AuthResponse:
    clean_name = payload.username.strip()
    if len(clean_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Le pseudo doit contenir au moins 2 caractères.",
        )
    lower_name = clean_name.lower()
    existing = db.scalar(select(User).where(User.username_lower == lower_name))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ce pseudo est déjà utilisé. Connectez-vous avec votre code PIN.",
        )

    user = User(
        username=clean_name,
        username_lower=lower_name,
        pin_hash=hash_pin(payload.pin),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.username)
    return AuthResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(payload: AuthRequest, db: Session = Depends(get_db)) -> AuthResponse:
    lower_name = payload.username.strip().lower()
    user = db.scalar(select(User).where(User.username_lower == lower_name))
    if user is None or not verify_pin(payload.pin, user.pin_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Pseudo ou code PIN incorrect.",
        )

    token = create_access_token(user.id, user.username)
    return AuthResponse(access_token=token, user=UserResponse.model_validate(user))


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.patch("/me/last-race", response_model=UserResponse)
def update_last_race(
    payload: UpdateLastRaceRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    if payload.last_race_id is not None:
        race = db.get(Race, payload.last_race_id)
        if race is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course introuvable.")
    current_user.last_race_id = payload.last_race_id
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return UserResponse.model_validate(current_user)
