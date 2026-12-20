from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Offshore 2D"
    jwt_secret: str = "change-me-in-production-offshore-2d-secret-key"
    jwt_algorithm: str = "HS256"
    jwt_expire_days: int = 30

    database_path: str = str(Path(__file__).resolve().parents[2] / "data" / "offshore.db")
    weather_cache_dir: str = str(Path(__file__).resolve().parents[2] / "data" / "weather_cache")
    weather_refresh_hours: int = 6
    sim_tick_seconds: float = 5.0
    enable_open_meteo: bool = True
    enable_background_workers: bool = True

    sail_change_penalty_factor: float = 0.70  # -30% speed
    sail_change_penalty_sim_seconds: int = 300  # 5 simulated minutes

    @property
    def data_dir(self) -> Path:
        return Path(__file__).resolve().parents[2] / "data"


settings = Settings()
