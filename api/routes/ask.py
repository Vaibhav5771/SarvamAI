import sqlite3

from fastapi import APIRouter, Depends

from ask_service import handle_ask
from auth import get_current_user_id, readable_book
from deps import can_spend, get_db
from voice_input import read_input

router = APIRouter(prefix="/books", tags=["ask"], dependencies=[Depends(readable_book)])


@router.post("/{book_id}/ask", dependencies=[Depends(can_spend)])
def ask(
    book_id: int,
    body: dict,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    """{text, lang, at_page, selected_text?} -> grounded answer (B1/B2).
    {audio (base64 webm), duration_s, lang, at_page, selected_text?} -> same,
    via Saaras STT first (P6)."""
    question, lang = read_input(db, body)

    return handle_ask(
        db,
        user_id=user_id,
        book_id=book_id,
        question=question,
        at_page=body.get("at_page"),
        selected_text=body.get("selected_text"),
        lang=lang,
        mode=body.get("mode"),
    )
