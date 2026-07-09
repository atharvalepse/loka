"""P1 Pulse: emotion detection + NLP-batch wiring + emotions endpoint."""

from __future__ import annotations

from datetime import timedelta

from app.api.pulse import emotions
from app.clients.google_nl import FakeGoogleNlClient
from app.core.timezone import now_ist
from app.models.mention import Mention
from app.models.politician import Politician
from app.services.emotion import EMOTIONS, detect_emotion
from app.services.nlp import process_nlp_batch
from sqlalchemy.orm import Session


# ── unit (no DB) ─────────────────────────────────────────────────────────────
def test_detect_emotion_basic() -> None:
    assert detect_emotion("I am so angry, this is shameful")[0] == "angry"
    assert detect_emotion("Thank you, wonderful work, we are happy")[0] == "happy"
    assert detect_emotion("We feel proud, garv hai")[0] == "proud"
    assert detect_emotion("fed up, still no water, kab tak")[0] == "frustrated"
    assert detect_emotion("betrayed, broken promise, dhoka")[0] == "disappointed"


def test_detect_emotion_none_and_confidence() -> None:
    emo, conf = detect_emotion("the meeting is at noon")
    assert emo is None and conf == 0.0
    emo2, conf2 = detect_emotion("")
    assert emo2 is None and conf2 == 0.0
    # A decisive single-emotion text gets full confidence.
    _, conf3 = detect_emotion("angry furious rage")
    assert conf3 == 1.0


def test_all_emotions_are_detectable() -> None:
    # Every canonical emotion has at least one keyword that resolves to it.
    samples = {
        "angry": "angry",
        "happy": "happy",
        "proud": "proud",
        "hopeful": "hopeful umeed",
        "frustrated": "frustrated fed up",
        "fearful": "fear unsafe danger",
        "disappointed": "disappointed let down",
    }
    for emo in EMOTIONS:
        assert detect_emotion(samples[emo])[0] == emo


# ── integration (DB; skips if Postgres down) ─────────────────────────────────
def _pol(db: Session) -> Politician:
    p = Politician(name="Emotion Demo")
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


def test_nlp_batch_assigns_emotion(db_session: Session) -> None:
    pol = _pol(db_session)
    now = now_ist()
    db_session.add(
        Mention(
            politician_id=pol.id,
            platform="ig",
            source_type="comment",
            platform_mention_id="m-emo-1",
            raw_text="This is shameful, I am furious and angry",
            platform_ts=now,
            processed=False,
        )
    )
    db_session.commit()

    n = process_nlp_batch(db_session, FakeGoogleNlClient(), politician_id=pol.id)
    assert n == 1
    m = db_session.query(Mention).filter_by(platform_mention_id="m-emo-1").one()
    assert m.emotion == "angry"
    assert (m.emotion_score or 0) > 0


def test_emotions_endpoint(db_session: Session) -> None:
    pol = _pol(db_session)
    now = now_ist()
    for i, txt in enumerate(["angry shameful", "angry furious", "happy wonderful", "proud garv"]):
        emo_txt = txt
        m = Mention(
            politician_id=pol.id,
            platform="x",
            source_type="mention",
            platform_mention_id=f"e-{i}",
            raw_text=emo_txt,
            platform_ts=now - timedelta(hours=i),
            processed=False,
        )
        db_session.add(m)
    db_session.commit()
    process_nlp_batch(db_session, FakeGoogleNlClient(), politician_id=pol.id)

    out = emotions(pol.id, window_hours=168, db=db_session)
    assert out.total_classified == 4
    assert out.dominant_emotion == "angry"  # 2 of 4
    top = next(s for s in out.emotions if s.emotion == "angry")
    assert top.count == 2 and top.pct == 50.0
    assert any(s.emotion == "angry" for s in out.samples)
