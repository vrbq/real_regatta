import os
import tempfile
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.db import Base, get_db
from app.core.seed import seed_races_and_bots
from app.main import app


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    eng = create_engine(f"sqlite:///{path}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=eng)
    TestingSessionLocal = sessionmaker(bind=eng, autocommit=False, autoflush=False, expire_on_commit=False)
    session = TestingSessionLocal()
    seed_races_and_bots(session)
    try:
        yield session
    finally:
        session.close()
        eng.dispose()
        Path(path).unlink(missing_ok=True)


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    prev_workers = settings.enable_background_workers
    settings.enable_background_workers = False

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()
    settings.enable_background_workers = prev_workers
