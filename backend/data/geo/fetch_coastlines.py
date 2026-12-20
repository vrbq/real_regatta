#!/usr/bin/env python3
"""Reproducible script to fetch Natural Earth 110m/50m land polygons GeoJSON."""
from pathlib import Path
import sys
import httpx

DEFAULT_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson"
OUT_PATH = Path(__file__).resolve().parent / "coastlines.geojson"


def fetch(url: str = DEFAULT_URL, dest: Path = OUT_PATH) -> None:
    print(f"Downloading coastlines from {url} -> {dest}")
    with httpx.Client(timeout=30.0, follow_redirects=True) as client:
        resp = client.get(url)
        resp.raise_for_status()
        dest.write_bytes(resp.content)
    print(f"Saved {dest.stat().st_size} bytes.")


if __name__ == "__main__":
    target_url = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_URL
    fetch(target_url)
