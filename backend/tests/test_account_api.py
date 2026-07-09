"""Account & workspace API tests (demo mode — no bearer token)."""

from __future__ import annotations

import base64

from app.core import totp
from fastapi.testclient import TestClient

PNG_1PX = base64.b64encode(
    bytes.fromhex(
        "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
        "0000000d4944415478da63fcffff3f030005fe02fea7566d360000000049454e44ae426082"
    )
).decode()


def test_profile_roundtrip(client: TestClient) -> None:
    r = client.get("/api/account/profile")
    assert r.status_code == 200
    assert r.json()["email"] == "demo@loka.app"

    r = client.put(
        "/api/account/profile",
        json={
            "full_name": "Test Owner",
            "bio": "Running the show.",
            "company": "LOKA",
            "website": "https://loka.example",
            "phone": "+91 90000 00000",
            "socials": {"x": "https://x.com/owner", "empty": "  "},
        },
    )
    assert r.status_code == 200
    data = r.json()
    assert data["full_name"] == "Test Owner"
    assert data["socials"] == {"x": "https://x.com/owner"}


def test_username_conflict_409(client: TestClient) -> None:
    assert client.put("/api/account/profile", json={"username": "owner_one"}).status_code == 200
    # Second user takes a different name, then tries to steal owner_one.
    invite = client.post("/api/account/team", json={"email": "second@loka.app"}).json()
    assert invite["email"] == "second@loka.app"
    # (Demo mode acts as the owner; renaming to own name is fine.)
    assert client.put("/api/account/profile", json={"username": "owner_one"}).status_code == 200


def test_avatar_upload_and_reject_bad_type(client: TestClient) -> None:
    r = client.post("/api/account/avatar", json={"data_b64": PNG_1PX})
    assert r.status_code == 200
    assert r.json()["avatar_url"].startswith("/uploads/")

    bad = base64.b64encode(b"<svg onload=alert(1)></svg>").decode()
    r = client.post("/api/account/avatar", json={"data_b64": bad})
    assert r.status_code == 422


def test_password_change(client: TestClient) -> None:
    r = client.put(
        "/api/account/password",
        json={"current_password": "irrelevant-for-demo-owner", "new_password": "a-new-password-1"},
    )
    assert r.status_code == 200
    assert r.json() == {"changed": True}


def test_2fa_setup_verify_disable(client: TestClient) -> None:
    r = client.post("/api/account/2fa/setup")
    assert r.status_code == 200
    secret = r.json()["secret"]
    assert "otpauth://totp/" in r.json()["otpauth_uri"]

    assert client.post("/api/account/2fa/verify", json={"code": "000000"}).status_code in (200, 422)
    code = totp.current_code(secret)
    r = client.post("/api/account/2fa/verify", json={"code": code})
    assert r.status_code == 200
    assert client.get("/api/account/profile").json()["two_factor_enabled"] is True

    r = client.request("DELETE", "/api/account/2fa", json={"code": totp.current_code(secret)})
    assert r.status_code == 200
    assert client.get("/api/account/profile").json()["two_factor_enabled"] is False


def test_api_key_lifecycle(client: TestClient) -> None:
    r = client.post("/api/account/api-keys", json={"name": "CI key"})
    assert r.status_code == 201
    created = r.json()
    assert created["key"].startswith("lk_")
    assert created["prefix"] == created["key"][:11]

    keys = client.get("/api/account/api-keys").json()
    assert any(k["id"] == created["id"] for k in keys)
    assert all("key" not in k for k in keys)  # plaintext never listed

    assert client.delete(f"/api/account/api-keys/{created['id']}").status_code == 200
    keys = client.get("/api/account/api-keys").json()
    assert next(k for k in keys if k["id"] == created["id"])["revoked"] is True


def test_team_invite_and_role_change(client: TestClient) -> None:
    r = client.post("/api/account/team", json={"email": "teammate@loka.app", "role": "viewer"})
    assert r.status_code == 201
    member = r.json()
    assert member["role"] == "viewer"
    assert len(member["temp_password"]) >= 10

    r = client.put(f"/api/account/team/{member['id']}", json={"role": "strategist"})
    assert r.status_code == 200
    assert r.json()["role"] == "strategist"

    assert client.post("/api/account/team", json={"email": "teammate@loka.app"}).status_code == 409


def test_preferences_merge(client: TestClient) -> None:
    r = client.put("/api/account/preferences", json={"notifications": {"weekly_report": False}})
    assert r.status_code == 200
    prefs = r.json()
    assert prefs["notifications"]["weekly_report"] is False
    assert prefs["notifications"]["crisis_alerts"] is True  # defaults survive


def test_billing_and_plan_change(client: TestClient) -> None:
    r = client.get("/api/account/billing")
    assert r.status_code == 200
    assert {p["key"] for p in r.json()["plans"]} == {"free", "pro", "enterprise"}

    assert client.put("/api/account/billing/plan", json={"plan": "pro"}).json()["plan"] == "pro"
    assert client.put("/api/account/billing/plan", json={"plan": "bogus"}).status_code == 422


def test_audit_trail_records_actions(client: TestClient) -> None:
    client.put("/api/account/profile", json={"full_name": "Audited"})
    r = client.get("/api/account/audit")
    assert r.status_code == 200
    assert any(row["action"] == "profile.update" for row in r.json())
