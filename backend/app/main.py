import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, boats, geo, health, races, weather
from app.core.config import settings
from app.core.db import SessionLocal, init_db
from app.core.seed import seed_races_and_bots
from app.workers.simulation import simulation_loop, weather_refresh_loop


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_races_and_bots(db)

    stop_event = asyncio.Event()
    tasks = []
    if settings.enable_background_workers:
        tasks.append(asyncio.create_task(simulation_loop(stop_event)))
        tasks.append(asyncio.create_task(weather_refresh_loop(stop_event)))

    try:
        yield
    finally:
        stop_event.set()
        for t in tasks:
            t.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)

# Permissive CORS for dev / VPN direct access if needed; in prod Nginx serves same origin.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(weather.router)
app.include_router(races.router)
app.include_router(boats.router)
app.include_router(geo.router)
