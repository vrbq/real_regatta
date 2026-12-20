from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.seed import seed_races_and_bots
from app.engine.routing import parse_checkpoints
from app.models.db_models import Boat, Race
from app.workers.simulation import tick_all_races, tick_boat


def test_seed_is_idempotent_with_3_races(client: TestClient, db_session: Session):
    # Calling seed again must not duplicate races or bots
    created = seed_races_and_bots(db_session)
    assert created == 0

    reg = client.post("/api/auth/register", json={"username": "SeedTester", "pin": "4321"})
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    res = client.get("/api/races", headers=headers)
    assert res.status_code == 200
    races = res.json()
    assert len(races) == 3
    slugs = {r["slug"] for r in races}
    assert slugs == {"sprint-manche-bretagne", "transat-atlantique", "tour-du-monde"}
    # Each race has 3 bots pre-seeded
    for r in races:
        assert r["boat_count"] == 3


def test_multi_device_continuity_phone_and_desktop(client: TestClient, db_session: Session):
    """Simulate Phone (Client A) and Desktop (Client B) logged into the same VPN account:
    - Client A registers & joins a race
    - Client B logs in with same username/PIN, sees last_race_id, changes heading/TWA + creates scheduled order
    - Client A fetches race detail and sees the exact synchronized heading, sail mode, and scheduled order.
    """
    # Client A (Phone) registers
    reg_a = client.post("/api/auth/register", json={"username": "Navigatrice", "pin": "2468"})
    assert reg_a.status_code == 201
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    races_a = client.get("/api/races", headers=headers_a).json()
    race_id = races_a[0]["id"]

    # Client A joins race
    join_a = client.post(f"/api/races/{race_id}/join", headers=headers_a)
    assert join_a.status_code == 201
    boat_id = join_a.json()["id"]

    # Client B (Desktop) logs in independently with same credentials
    login_b = client.post("/api/auth/login", json={"username": "navigatrice", "pin": "2468"})
    assert login_b.status_code == 200
    assert login_b.json()["user"]["last_race_id"] == race_id
    headers_b = {"Authorization": f"Bearer {login_b.json()['access_token']}"}

    # Client B changes heading & sail mode and schedules a TIME order
    ctrl_b = client.patch(
        f"/api/boats/{boat_id}/control",
        headers=headers_b,
        json={"mode": "TWA", "target_value": -95.0, "sail_mode": "MANUAL", "current_sail": "GENNAKER"},
    )
    assert ctrl_b.status_code == 200

    exec_time = (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat()
    ord_b = client.post(
        f"/api/boats/{boat_id}/orders",
        headers=headers_b,
        json={"order_type": "TIME", "execute_at": exec_time, "mode": "HDG", "target_value": 280.0},
    )
    assert ord_b.status_code == 201
    order_id = ord_b.json()["id"]

    # Client A refreshes race state and sees exact changes from Client B
    detail_a = client.get(f"/api/races/{race_id}", headers=headers_a)
    assert detail_a.status_code == 200
    body_a = detail_a.json()
    assert body_a["my_boat"]["mode"] == "TWA"
    assert body_a["my_boat"]["target_value"] == -95.0
    assert body_a["my_boat"]["sail_mode"] == "MANUAL"
    assert body_a["my_boat"]["current_sail"] == "GENNAKER"
    assert len(body_a["my_orders"]) == 1
    assert body_a["my_orders"][0]["id"] == order_id
    assert body_a["my_orders"][0]["target_value"] == 280.0

    # Projection 24h and polar endpoint both work
    proj = client.get(f"/api/boats/{boat_id}/projection", headers=headers_a)
    assert proj.status_code == 200
    assert len(proj.json()["points"]) > 1

    pol = client.get(f"/api/boats/{boat_id}/polar", headers=headers_a)
    assert pol.status_code == 200
    assert len(pol.json()["curve"]) > 10
    assert "vmg_upwind" in pol.json()


def test_simulation_tick_orders_grounding_and_bots(client: TestClient, db_session: Session):
    reg = client.post("/api/auth/register", json={"username": "TickSkipper", "pin": "1111"})
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    races = client.get("/api/races", headers=headers).json()
    sprint = next(r for r in races if r["slug"] == "sprint-manche-bretagne")
    boat_id = client.post(f"/api/races/{sprint['id']}/join", headers=headers).json()["id"]

    # Schedule an order due immediately
    past_time = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
    client.post(
        f"/api/boats/{boat_id}/orders",
        headers=headers,
        json={"order_type": "TIME", "execute_at": past_time, "mode": "HDG", "target_value": 270.0},
    )

    # Advance simulation by 10 real seconds (x60 = 600s simulated)
    future = datetime.now(timezone.utc) + timedelta(seconds=10)
    tick_all_races(db_session, now=future)

    boat = db_session.get(Boat, boat_id)
    assert boat is not None
    assert boat.mode == "HDG"
    assert boat.target_value == 270.0
    assert boat.speed > 0.0

    # Force boat just north of Ouessant heading South into Ouessant -> must ground
    race = db_session.get(Race, sprint["id"])
    cps = parse_checkpoints(race.checkpoints_geojson)
    boat.lat = 48.50
    boat.lon = -5.08
    boat.mode = "HDG"
    boat.target_value = 180.0
    boat.is_grounded = False
    tick_boat(db_session, boat, race, cps, future + timedelta(seconds=30), override_dt_sim_seconds=1800.0)
    db_session.commit()
    assert boat.is_grounded is True
    assert boat.speed == 0.0
