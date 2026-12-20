from datetime import datetime, timezone
import json
from pathlib import Path
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.engine.routing import compute_dtf_nm, parse_checkpoints
from app.models.db_models import Boat, Race, TrackPoint

BOT_NAMES = ["Bot Mistral", "Bot Alizé", "Bot Sirocco"]


def seed_races_and_bots(db: Session) -> int:
    """Idempotently load preconfigured races from backend/data/races/*.json and spawn bots."""
    races_dir: Path = settings.data_dir / "races"
    if not races_dir.exists():
        return 0

    created = 0
    now = datetime.now(timezone.utc)

    for json_file in sorted(races_dir.glob("*.json")):
        cfg = json.loads(json_file.read_text(encoding="utf-8"))
        slug = cfg["slug"]
        race = db.scalar(select(Race).where(Race.slug == slug))
        if race is None:
            race = Race(
                slug=slug,
                name=cfg["name"],
                description=cfg.get("description", ""),
                start_time=now,
                time_scale=float(cfg.get("time_scale", 1.0)),
                boat_class=cfg.get("boat_class", "imoca"),
                bounds_geojson=json.dumps(cfg.get("bounds", {})),
                checkpoints_geojson=json.dumps({"start": cfg["start"], "checkpoints": cfg["checkpoints"]}),
                status="active",
            )
            db.add(race)
            db.flush()
            created += 1

        # Ensure bots exist for this race (idempotent)
        existing_bots = set(
            db.scalars(select(Boat.name).where(Boat.race_id == race.id, Boat.is_bot.is_(True))).all()
        )
        start = cfg["start"]
        checkpoints = parse_checkpoints(race.checkpoints_geojson)
        for idx, bot_name in enumerate(BOT_NAMES):
            if bot_name in existing_bots:
                continue
            lat = float(start["lat"]) + (idx - 1) * 0.03
            lon = float(start["lon"]) + (idx - 1) * 0.03
            hdg = float(start.get("heading", 240.0))
            dtf = compute_dtf_nm(lat, lon, checkpoints, 0)
            bot = Boat(
                user_id=None,
                is_bot=True,
                race_id=race.id,
                name=bot_name,
                lat=lat,
                lon=lon,
                heading=hdg,
                mode="HDG",
                target_value=hdg,
                sail_mode="AUTO",
                current_sail="JIB",
                speed=0.0,
                is_grounded=False,
                next_checkpoint_idx=0,
                dtf_nm=dtf,
                last_update=now,
            )
            db.add(bot)
            db.flush()
            db.add(
                TrackPoint(
                    boat_id=bot.id,
                    timestamp=now,
                    lat=lat,
                    lon=lon,
                    speed=0.0,
                    tws=0.0,
                    twa=0.0,
                    heading=hdg,
                )
            )

    db.commit()
    return created
