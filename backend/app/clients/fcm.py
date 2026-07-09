"""Firebase Cloud Messaging client (spike/crisis push).

`FakeFcmClient` records pushes in memory so the spike test can assert exactly one
push fired per spike event. `RealFcmClient` is a working FCM HTTP v1 implementation
that publishes to a per-politician topic (``loka_politician_<id>``) so devices
subscribe by topic and we need no device-token registry. It signs a service-account
JWT (RS256 via ``cryptography``, already a dependency) to mint an OAuth2 access
token, caches it, and posts the message. Every failure degrades to ``False`` so a
missing/invalid credential never crashes an ingestion cycle (architecture rule 3).
"""

from __future__ import annotations

import base64
import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

import httpx

from app.config import Settings, get_settings
from app.core.logging import get_logger

log = get_logger("clients.fcm")

_TOKEN_URL = "https://oauth2.googleapis.com/token"
_SCOPE = "https://www.googleapis.com/auth/firebase.messaging"


@dataclass
class PushMessage:
    politician_id: int
    title: str
    body: str
    dedupe_key: str


class FcmClient(Protocol):
    def send(self, msg: PushMessage) -> bool: ...


class FakeFcmClient:
    """In-memory FCM used by tests + offline mode. Inspect ``.sent``."""

    def __init__(self) -> None:
        self.sent: list[PushMessage] = []

    def send(self, msg: PushMessage) -> bool:
        self.sent.append(msg)
        log.info("fcm_fake_push", politician_id=msg.politician_id, dedupe_key=msg.dedupe_key)
        return True


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


class RealFcmClient:
    """Live FCM client (HTTP v1, topic-based). Active when not in demo mode."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._sa: dict[str, Any] | None = None
        self._access_token: str | None = None
        self._token_exp: float = 0.0

    def _service_account(self) -> dict[str, Any] | None:
        if self._sa is None:
            path = Path(self.settings.fcm_service_account_json)
            if not path.exists():
                return None
            self._sa = json.loads(path.read_text())
        return self._sa

    def _access(self) -> str | None:
        """Return a cached OAuth2 access token, minting a new one if expired."""
        if self._access_token and time.time() < self._token_exp - 60:
            return self._access_token
        sa = self._service_account()
        if not sa:
            return None
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import padding
        from cryptography.hazmat.primitives.asymmetric.rsa import RSAPrivateKey

        now = int(time.time())
        header = {"alg": "RS256", "typ": "JWT"}
        claims = {
            "iss": sa["client_email"],
            "scope": _SCOPE,
            "aud": _TOKEN_URL,
            "iat": now,
            "exp": now + 3600,
        }
        signing_input = (
            f"{_b64url(json.dumps(header).encode())}.{_b64url(json.dumps(claims).encode())}"
        )
        key = serialization.load_pem_private_key(sa["private_key"].encode(), password=None)
        if not isinstance(key, RSAPrivateKey):
            log.warning("fcm_bad_key_type")
            return None
        signature = key.sign(signing_input.encode(), padding.PKCS1v15(), hashes.SHA256())
        assertion = f"{signing_input}.{_b64url(signature)}"

        resp = httpx.post(
            _TOKEN_URL,
            data={
                "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                "assertion": assertion,
            },
            timeout=30,
        )
        if resp.status_code >= 400:
            log.warning("fcm_token_failed", status=resp.status_code)
            return None
        data = resp.json()
        self._access_token = str(data["access_token"])
        self._token_exp = time.time() + int(data.get("expires_in", 3600))
        return self._access_token

    def send(self, msg: PushMessage) -> bool:
        try:
            sa = self._service_account()
            token = self._access()
            if not sa or not token:
                log.warning("fcm_not_configured", politician_id=msg.politician_id)
                return False
            project_id = sa["project_id"]
            payload = {
                "message": {
                    "topic": f"loka_politician_{msg.politician_id}",
                    "notification": {"title": msg.title, "body": msg.body},
                    "data": {"dedupe_key": msg.dedupe_key},
                }
            }
            resp = httpx.post(
                f"https://fcm.googleapis.com/v1/projects/{project_id}/messages:send",
                headers={"Authorization": f"Bearer {token}"},
                json=payload,
                timeout=30,
            )
            ok = resp.status_code < 400
            if not ok:
                log.warning("fcm_send_failed", status=resp.status_code, body=resp.text[:200])
            else:
                log.info("fcm_push_sent", politician_id=msg.politician_id)
            return ok
        except Exception as exc:  # noqa: BLE001 - push must never crash the cycle
            log.warning("fcm_send_error", error=str(exc))
            return False


# Process-wide Fake instance so demo-mode pushes are inspectable across a run.
_FAKE_SINGLETON = FakeFcmClient()


def get_fcm_client(settings: Settings | None = None) -> FcmClient:
    settings = settings or get_settings()
    if settings.use_fake_clients:
        return _FAKE_SINGLETON
    return RealFcmClient(settings)
