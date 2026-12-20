import json

from fastapi import APIRouter

from app.core.config import settings

router = APIRouter(prefix="/api/geo", tags=["geo"])


@router.get("/coastlines")
def get_coastlines():
    path = settings.data_dir / "geo" / "coastlines.geojson"
    if not path.exists():
        return {"type": "FeatureCollection", "features": []}
    return json.loads(path.read_text(encoding="utf-8"))
