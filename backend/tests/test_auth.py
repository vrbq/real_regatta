from fastapi.testclient import TestClient


def test_health_endpoint(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["db"] == "ok"


def test_register_login_and_me_case_insensitive(client: TestClient):
    # Register with username + 4-digit PIN
    res = client.post("/api/auth/register", json={"username": "SkipperAlex", "pin": "1234"})
    assert res.status_code == 201
    data = res.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["username"] == "SkipperAlex"
    token = data["access_token"]

    # Duplicate register (case insensitive) should fail with 409
    dup = client.post("/api/auth/register", json={"username": "skipperalex", "pin": "9999"})
    assert dup.status_code == 409

    # Login with wrong PIN fails
    bad = client.post("/api/auth/login", json={"username": "skipperalex", "pin": "0000"})
    assert bad.status_code == 401

    # Login from another device (different casing) succeeds
    ok = client.post("/api/auth/login", json={"username": "SKIPPERALEX", "pin": "1234"})
    assert ok.status_code == 200
    token2 = ok.json()["access_token"]

    # Both tokens resolve to the same user via /api/auth/me
    me1 = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    me2 = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token2}"})
    assert me1.status_code == 200
    assert me2.status_code == 200
    assert me1.json()["id"] == me2.json()["id"]
    assert me1.json()["username"] == "SkipperAlex"


def test_auth_me_requires_valid_bearer(client: TestClient):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer invalid.token.here"}).status_code == 401
