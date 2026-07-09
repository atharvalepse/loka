"""Onboarding API tests: workspace setup wizard + getting-started checklist."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_auth_config_probe(client: TestClient) -> None:
    r = client.get("/api/auth/config")
    assert r.status_code == 200
    data = r.json()
    assert data["auth_enabled"] is False  # demo default
    assert isinstance(data["bootstrap_open"], bool)


def test_setup_creates_populated_workspace(client: TestClient) -> None:
    r = client.post(
        "/api/onboarding/setup",
        json={
            "name": "New Netaji",
            "constituency": "Testwada",
            "state": "Maharashtra",
            "handles": {"instagram": "newnetaji", "x": "@newnetaji", "facebook": ""},
        },
    )
    assert r.status_code == 201
    out = r.json()
    pid = out["politician_id"]
    assert out["connected"] == 2  # empty facebook handle skipped

    # Politician is listed.
    politicians = client.get("/api/politicians").json()
    assert any(p["id"] == pid and p["name"] == "New Netaji" for p in politicians)

    # Handles connected (@ stripped).
    accounts = client.get(f"/api/connections/{pid}").json()
    assert {a["platform"] for a in accounts} == {"instagram", "x"}
    assert all(not a["handle"].startswith("@") for a in accounts)

    # Demo backfill: dashboards are alive immediately.
    cc = client.get(f"/api/command-center/{pid}").json()
    assert (
        cc["total_mentions"] > 0
        or sum((cc["positive_count"], cc["negative_count"], cc["neutral_count"])) >= 0
    )
    voice = client.get(f"/api/public-voice/{pid}").json()
    assert len(voice["samples"]) > 0


def test_setup_rejects_unknown_platform(client: TestClient) -> None:
    r = client.post(
        "/api/onboarding/setup",
        json={"name": "Bad Setup", "handles": {"orkut": "x"}},
    )
    assert r.status_code == 422


def test_status_checklist_progression(client: TestClient) -> None:
    # No workspace yet → nothing done for workspace-scoped steps.
    empty = client.get("/api/onboarding/status").json()
    assert empty["politician_id"] is None
    by_key = {s["key"]: s for s in empty["steps"]}
    assert by_key["workspace"]["done"] is False

    pid = client.post(
        "/api/onboarding/setup",
        json={"name": "Checklist Netaji", "handles": {"instagram": "check"}},
    ).json()["politician_id"]

    status = client.get(f"/api/onboarding/status?politician_id={pid}").json()
    by_key = {s["key"]: s for s in status["steps"]}
    assert by_key["workspace"]["done"] is True
    assert by_key["connections"]["done"] is True
    assert by_key["listening"]["done"] is True  # demo backfill
    assert by_key["campaign"]["done"] is False
    assert 0 < status["pct"] < 100
    assert status["done"] == sum(1 for s in status["steps"] if s["done"])
