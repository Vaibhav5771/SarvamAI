import sqlite3

from fastapi import APIRouter, Depends, HTTPException
from openai import APIStatusError
from sarvamai.core.api_error import ApiError

from auth import get_current_user_id
from books_repo import get_book
from deps import get_db
from talk_service import handle_talk
from turns_repo import get_turn

router = APIRouter(prefix="/books", tags=["talk"], dependencies=[Depends(get_current_user_id)])

LONGEST = 2000  # characters: well past a minute of speech


@router.post("/{book_id}/talk")
def talk(
    book_id: int,
    body: dict,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    """{text, lang, at_page, selected_text?, mode?, turn_id?, listening?} -> whatever the
    remark called for. turn_id is the last turn of this call; listening, that at_page was being read out."""
    if get_book(db, book_id) is None:
        raise HTTPException(status_code=404, detail="book not found")
    text = str(body.get("text") or "").strip()
    if not 1 <= len(text) <= LONGEST:
        raise HTTPException(status_code=400, detail=f"text must be 1 to {LONGEST} characters")
    turn = None
    if body.get("turn_id") is not None:
        turn = get_turn(db, body["turn_id"], user_id=user_id, book_id=book_id)
        if turn is None:
            raise HTTPException(status_code=404, detail="no such turn")
    try:
        return handle_talk(
            db, user_id=user_id, book_id=book_id, text=text, lang=body.get("lang") or "hi-IN",
            at_page=body.get("at_page"), selected_text=body.get("selected_text"),
            mode=body.get("mode"), turn=turn, listening=body.get("listening") is True,
        )
    except (ApiError, APIStatusError) as exc:  # the second from embeddings, which go through OpenAI's client
        status = exc.status_code if exc.status_code in (402, 429) else 502
        raise HTTPException(status_code=status, detail="Sarvam didn't answer") from exc
