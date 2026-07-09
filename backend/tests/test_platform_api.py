"""P7 platform API tests: connections, campaigns, assets, automations,
notifications, analytics, content workflow, rate limiter unit."""

from __future__ import annotations

import base64
from datetime import date, timedelta

from app.models.politician import Politician
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

PNG_1PX = base64.b64encode(
    bytes.fromhex(
        "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
        "0000000d4944415478da63fcffff3f030005fe02fea7566d360000000049454e44ae426082"
    )
).decode()


def _politician(db: Session) -> Politician:
    pol = Politician(name="Platform Demo", constituency="Testpur")
    db.add(pol)
    db.commit()
    db.refresh(pol)
    return pol


# ── Connections ──────────────────────────────────────────────────────────────
def test_connections_lifecycle(client: TestClient, db_session: Session) -> None:
    pid = _politician(db_session).id

    providers = client.get("/api/connections/providers").json()
    assert {p["platform"] for p in providers} >= {"instagram", "tiktok", "google_business"}

    r = client.post(f"/api/connections/{pid}", json={"platform": "instagram", "handle": "@netaji"})
    assert r.status_code == 201
    account = r.json()
    assert account["handle"] == "netaji"  # @ stripped
    assert account["status"] == "connected"
    assert account["followers"] > 0

    # Duplicate connect rejected.
    r = client.post(f"/api/connections/{pid}", json={"platform": "instagram", "handle": "netaji"})
    assert r.status_code == 422
    # Unknown platform rejected.
    r = client.post(f"/api/connections/{pid}", json={"platform": "orkut", "handle": "x"})
    assert r.status_code == 422

    checked = client.post(f"/api/connections/{pid}/health-check").json()
    assert all(a["health"] > 0 for a in checked if a["status"] != "disconnected")

    r = client.delete(f"/api/connections/{pid}/{account['id']}")
    assert r.status_code == 200
    assert r.json()["status"] == "disconnected"


# ── Campaigns ────────────────────────────────────────────────────────────────
def test_campaign_crud_tasks_and_analytics(client: TestClient, db_session: Session) -> None:
    pid = _politician(db_session).id
    body = {
        "name": "Test Drive",
        "goal": "Win the narrative",
        "budget_total": 1000,
        "budget_spent": 250,
        "platforms": ["instagram"],
        "topics": ["water"],
        "start_date": date.today().isoformat(),
        "end_date": (date.today() + timedelta(days=10)).isoformat(),
    }
    r = client.post(f"/api/campaigns/{pid}", json=body)
    assert r.status_code == 201
    campaign = r.json()
    assert campaign["analytics"]["budget_used_pct"] == 25

    # Dates validated.
    bad = dict(body, end_date=date.today().replace(year=2000).isoformat())
    assert client.post(f"/api/campaigns/{pid}", json=bad).status_code == 422

    r = client.post(
        f"/api/campaigns/{pid}/{campaign['id']}/tasks",
        json={"title": "Shoot reel", "is_milestone": True},
    )
    assert r.status_code == 201
    task = r.json()
    r = client.put(
        f"/api/campaigns/{pid}/{campaign['id']}/tasks/{task['id']}", json={"status": "done"}
    )
    assert r.json()["status"] == "done"

    detail = client.get(f"/api/campaigns/{pid}").json()[0]
    assert detail["analytics"]["tasks_done"] == 1

    assert client.delete(f"/api/campaigns/{pid}/{campaign['id']}").json() == {"deleted": True}
    assert client.get(f"/api/campaigns/{pid}").json() == []


# ── Assets ───────────────────────────────────────────────────────────────────
def test_asset_upload_generate_filter(client: TestClient, db_session: Session) -> None:
    pid = _politician(db_session).id

    r = client.post(
        f"/api/assets/{pid}",
        json={
            "title": "Poster",
            "data_b64": PNG_1PX,
            "tags": ["Poster", " "],
            "collection": "Drive",
        },
    )
    assert r.status_code == 201
    asset = r.json()
    assert asset["mime"] == "image/png"
    assert asset["tags"] == ["poster"]

    # Executables rejected by magic-byte sniffing.
    exe = base64.b64encode(b"MZ\x90\x00" + b"0" * 64).decode()
    assert (
        client.post(f"/api/assets/{pid}", json={"title": "x", "data_b64": exe}).status_code == 422
    )

    r = client.post(f"/api/assets/{pid}/generate", json={"prompt": "Ward poster"})
    assert r.status_code == 201
    assert r.json()["kind"] == "ai_image"

    # Favorite + filters.
    client.put(f"/api/assets/{pid}/{asset['id']}", json={"favorite": True})
    favs = client.get(f"/api/assets/{pid}", params={"favorites": True}).json()
    assert [a["id"] for a in favs] == [asset["id"]]
    assert client.get(f"/api/assets/{pid}", params={"search": "poster"}).json()
    assert client.get(f"/api/assets/{pid}", params={"collection": "Drive"}).json()

    # Archive hides from the default view.
    client.put(f"/api/assets/{pid}/{asset['id']}", json={"archived": True})
    assert all(a["id"] != asset["id"] for a in client.get(f"/api/assets/{pid}").json())
    assert client.get(f"/api/assets/{pid}", params={"archived": True}).json()


# ── Automations ──────────────────────────────────────────────────────────────
def test_automation_create_run_history(client: TestClient, db_session: Session) -> None:
    pid = _politician(db_session).id

    recipes = client.get("/api/automations/recipes").json()
    assert {r["kind"] for r in recipes} == {
        "weekly_content",
        "analytics_report",
        "reply_suggestions",
    }

    r = client.post(
        f"/api/automations/{pid}", json={"kind": "analytics_report", "schedule": "weekly"}
    )
    assert r.status_code == 201
    auto = r.json()
    assert auto["enabled"] is True

    assert client.post(f"/api/automations/{pid}", json={"kind": "nope"}).status_code == 422

    r = client.post(f"/api/automations/{pid}/{auto['id']}/run")
    assert r.status_code == 200
    ran = r.json()
    assert ran["last_run_at"] is not None
    assert ran["last_runs"] and ran["last_runs"][0]["status"] == "success"

    # The report recipe pushed a notification.
    notes = client.get(f"/api/notifications/{pid}").json()
    assert notes["unread"] >= 1
    assert any(n["kind"] == "report" for n in notes["items"])

    r = client.put(f"/api/automations/{pid}/{auto['id']}", json={"enabled": False})
    assert r.json()["enabled"] is False


# ── Notifications ────────────────────────────────────────────────────────────
def test_notifications_mark_read(client: TestClient, db_session: Session) -> None:
    pid = _politician(db_session).id
    from app.services import notify

    notify.push(db_session, pid, kind="system", title="One")
    notify.push(db_session, pid, kind="system", title="Two")
    db_session.commit()

    page = client.get(f"/api/notifications/{pid}").json()
    assert page["unread"] == 2

    first_id = page["items"][0]["id"]
    page = client.post(f"/api/notifications/{pid}/read", json={"ids": [first_id]}).json()
    assert page["unread"] == 1

    page = client.post(f"/api/notifications/{pid}/read", json={"ids": []}).json()
    assert page["unread"] == 0


# ── Analytics ────────────────────────────────────────────────────────────────
def test_executive_analytics_shape(client: TestClient, db_session: Session) -> None:
    pid = _politician(db_session).id
    r = client.get(f"/api/analytics/{pid}/executive")
    assert r.status_code == 200
    data = r.json()
    assert len(data["best_times"]["grid"]) == 7
    assert len(data["best_times"]["grid"][0]) == 24
    assert data["summary"]["engagement_rate_pct"] >= 0


# ── Content workflow ─────────────────────────────────────────────────────────
def test_content_item_workflow(client: TestClient, db_session: Session) -> None:
    pid = _politician(db_session).id
    r = client.post(
        f"/api/studio/{pid}/plan/items",
        json={
            "scheduled_date": date.today().isoformat(),
            "channel": "instagram",
            "title": "Draft reel",
            "status": "draft",
        },
    )
    assert r.status_code == 201
    item = r.json()

    r = client.patch(
        f"/api/studio/{pid}/plan/items/{item['id']}", json={"status": "pending_approval"}
    )
    assert r.json()["status"] == "pending_approval"

    r = client.patch(f"/api/studio/{pid}/plan/items/{item['id']}", json={"status": "planned"})
    assert r.json()["approved_by"] is not None

    r = client.patch(f"/api/studio/{pid}/plan/items/{item['id']}", json={"status": "done"})
    assert r.json()["published_at"] is not None

    # Approval + publish notifications landed.
    kinds = {n["kind"] for n in client.get(f"/api/notifications/{pid}").json()["items"]}
    assert {"approval", "publishing"} <= kinds

    # Reschedule via drag-drop endpoint.
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    r = client.patch(
        f"/api/studio/{pid}/plan/items/{item['id']}", json={"scheduled_date": tomorrow}
    )
    assert r.json()["scheduled_date"] == tomorrow

    assert client.delete(f"/api/studio/{pid}/plan/items/{item['id']}").json() == {"deleted": True}


# ── Rate limiter (unit) ─────────────────────────────────────────────────────
def test_rate_limiter_sliding_window() -> None:
    from app.core.middleware import RateLimitMiddleware

    mw = RateLimitMiddleware(lambda: None)  # app unused for _allow
    store: dict = {}
    assert all(mw._allow(store, "ip", 3, 60.0) for _ in range(3))
    assert mw._allow(store, "ip", 3, 60.0) is False  # 4th call over budget
    assert mw._allow(store, "other-ip", 3, 60.0) is True  # isolated per key
