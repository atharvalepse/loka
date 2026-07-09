"""Studio (P6 future-ready modules): AI Speech Writer, Manifesto Generator,
Townhall Simulator, and Predictive Sentiment / Election Forecasting.

The generative pieces use the configured LLM grounded in the politician's profile
and current top issues; the forecast is a deterministic least-squares projection
over the daily sentiment series. All read from our own data (architecture rule 1).
"""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.clients.llm import LlmClient
from app.core.timezone import floor_to_hour_ist, now_ist
from app.models.aggregate import Aggregate
from app.models.mention import Mention
from app.models.politician import Politician


def top_issues(db: Session, politician_id: int, window_hours: int = 336, n: int = 5) -> list[str]:
    """Most-discussed topics for grounding generative output."""
    since = now_ist() - timedelta(hours=window_hours)
    rows = (
        db.execute(
            select(Mention.topics).where(
                Mention.politician_id == politician_id, Mention.platform_ts >= since
            )
        )
        .scalars()
        .all()
    )
    counts: Counter[str] = Counter()
    for topics in rows:
        for t in topics or []:
            counts[t] += 1
    return [t for t, _ in counts.most_common(n)]


# ── Generative (LLM) ─────────────────────────────────────────────────────────
def generate_speech(
    llm: LlmClient,
    pol: Politician,
    *,
    topic: str,
    occasion: str,
    tone: str,
    issues: list[str],
    max_tokens: int = 900,
) -> str:
    where = f" of {pol.constituency}" if pol.constituency else ""
    concerns = ", ".join(issues) or "local development"
    system = (
        f"You are a speechwriter for {pol.name}, an Indian public representative{where}. "
        f"Write a {tone} speech for the occasion: {occasion}. Center it on: {topic}. "
        f"Weave in these live local concerns where natural: {concerns}. "
        "Structure: warm greeting, 2-3 substantive points with concrete commitments, "
        "an uplifting close. Keep it authentic and specific — no empty rhetoric. "
        "Output only the speech."
    )
    out = llm.complete(system, f"Topic: {topic}. Occasion: {occasion}.", max_tokens=max_tokens)
    return out.strip() or (
        f"Respected citizens{where}, thank you for gathering on this {occasion}. "
        f"Today I want to speak about {topic}. We have heard your concerns on "
        f"{', '.join(issues) or 'the issues that matter most'}, and we are committed to act. "
        "Together, we will build the future you deserve. Jai Hind."
    )


def generate_manifesto(
    llm: LlmClient, pol: Politician, *, issues: list[str], max_tokens: int = 1000
) -> str:
    where = f" for {pol.constituency}" if pol.constituency else ""
    raised = ", ".join(issues) or "development, jobs, civic services"
    system = (
        f"You are drafting a campaign manifesto{where} for {pol.name}. "
        f"Build it around the issues people are actually raising: {raised}. "
        "Produce a titled manifesto with 5-7 concrete, credible promises grouped by theme, "
        "each with a one-line 'how'. Avoid over-promising. Output only the manifesto."
    )
    out = llm.complete(system, "Generate the manifesto.", max_tokens=max_tokens)
    return out.strip() or (
        f"# A Promise{where}\n\n" + "\n".join(f"- Act decisively on {i}." for i in issues)
    )


def simulate_townhall(
    llm: LlmClient, pol: Politician, *, statement: str, issues: list[str], max_tokens: int = 800
) -> str:
    system = (
        f"You simulate a town-hall audience reaction for {pol.name}. Given a statement the "
        "politician plans to make, predict how different voter groups (students, farmers, women, "
        "business owners, senior citizens) are likely to react, and list the 3 toughest questions "
        f"they'd ask. Ground it in current concerns: {', '.join(issues) or 'local issues'}. "
        "Be candid about risks. Output a concise briefing."
    )
    out = llm.complete(system, f"Planned statement: {statement}", max_tokens=max_tokens)
    return out.strip() or (
        "Likely reactions are mixed. Expect tough questions on delivery timelines, funding, "
        "and past promises. Prepare specifics before going public."
    )


# ── Forecast (deterministic) ─────────────────────────────────────────────────
@dataclass
class ForecastPoint:
    day: str
    score: float
    kind: str  # history | forecast


@dataclass
class SentimentForecast:
    points: list[ForecastPoint] = field(default_factory=list)
    slope_per_day: float = 0.0
    direction: str = "flat"  # rising | falling | flat
    projected_30d: float = 50.0


def forecast_sentiment(
    db: Session, politician_id: int, *, days_back: int = 14, days_forward: int = 7
) -> SentimentForecast:
    """Least-squares projection of the daily sentiment series."""
    now = floor_to_hour_ist(now_ist())
    since = now - timedelta(days=days_back)
    aggs = (
        db.execute(
            select(Aggregate)
            .where(Aggregate.politician_id == politician_id, Aggregate.bucket_hour >= since)
            .order_by(Aggregate.bucket_hour.asc())
        )
        .scalars()
        .all()
    )
    # Daily average sentiment.
    by_day: dict[str, list[int]] = defaultdict(list)
    for a in aggs:
        by_day[a.bucket_hour.date().isoformat()].append(a.sentiment_score)
    days = sorted(by_day)

    fc = SentimentForecast()
    if not days:
        return fc

    # Index the regression by REAL calendar-day offsets from the first day, so
    # gaps in history don't distort the slope or the projection horizon.
    first_date = date.fromisoformat(days[0])
    series = [
        ((date.fromisoformat(d) - first_date).days, sum(by_day[d]) / len(by_day[d])) for d in days
    ]
    fc.points = [
        ForecastPoint(day=d, score=round(by_day_avg(by_day[d]), 1), kind="history") for d in days
    ]

    # Linear regression y = m*x + b over the calendar-day index.
    n = len(series)
    sx = sum(x for x, _ in series)
    sy = sum(y for _, y in series)
    sxx = sum(x * x for x, _ in series)
    sxy = sum(x * y for x, y in series)
    denom = n * sxx - sx * sx
    m = (n * sxy - sx * sy) / denom if denom else 0.0
    b = (sy - m * sx) / n
    fc.slope_per_day = round(m, 3)
    fc.direction = "rising" if m > 0.3 else "falling" if m < -0.3 else "flat"

    today = now.date()
    for k in range(1, days_forward + 1):
        future = today + timedelta(days=k)
        x = (future - first_date).days
        score = max(0.0, min(100.0, m * x + b))
        fc.points.append(
            ForecastPoint(day=future.isoformat(), score=round(score, 1), kind="forecast")
        )
    x30 = (today + timedelta(days=30) - first_date).days
    fc.projected_30d = round(max(0.0, min(100.0, m * x30 + b)), 1)
    return fc


def by_day_avg(scores: list[int]) -> float:
    return sum(scores) / len(scores) if scores else 50.0
