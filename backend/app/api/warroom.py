"""War Room (flagship) API — the conversational AI command center.

``POST /api/warroom/{politician_id}/ask`` answers a strategist's question by
reasoning over our own pre-computed data. This is the one read endpoint that
*does* invoke the LLM (everything it reasons over is already in our DB, so it
still never calls an external social API on the request path).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.clients.llm import get_warroom_llm_client
from app.database import get_db
from app.models.politician import Politician
from app.schemas.warroom import WarRoomAnswer, WarRoomAskIn
from app.services.warroom import answer_question

router = APIRouter(prefix="/api/warroom", tags=["warroom"])


@router.post("/{politician_id}/ask", response_model=WarRoomAnswer)
def ask(
    politician_id: int,
    body: WarRoomAskIn,
    db: Session = Depends(get_db),
) -> WarRoomAnswer:
    """Answer a strategic question grounded in the politician's monitoring data."""
    if db.get(Politician, politician_id) is None:
        raise HTTPException(status_code=404, detail="politician not found")
    llm = get_warroom_llm_client()
    result = answer_question(db, llm, politician_id, body.question, body.window_hours)
    return WarRoomAnswer(**result)
