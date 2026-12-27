import logging
import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from answer import AnswerParseError
from ask_service import _log_chat_usage
from auth import get_current_user_id
from book_note import generate_book_note
from deps import can_spend, get_db

router = APIRouter(prefix="/notes", tags=["notes"], dependencies=[Depends(get_current_user_id)])
log = logging.getLogger(__name__)

LONGEST = {"title": 200, "author": 200, "genre": 40}


@router.post("", dependencies=[Depends(can_spend)])
def write_note(body: dict, db: sqlite3.Connection = Depends(get_db)):
    """{title, author, genre} -> {summary, published}, each null when the model
    doesn't know. Written on the spot and never stored."""
    book = {k: str(body.get(k) or "").strip() for k in LONGEST}
    if any(not 1 <= len(book[k]) <= most for k, most in LONGEST.items()):
        raise HTTPException(status_code=400, detail="title and author must be 1 to 200 characters, genre 1 to 40")
    try:
        note = generate_book_note(**book)
    except AnswerParseError as exc:
        _log_chat_usage(db, exc.usage)  # it was billed all the same
        log.warning("book note unreadable: %s", exc)
        raise HTTPException(status_code=502, detail="no note could be written") from exc
    except Exception as exc:  # noqa: BLE001 - the SDK and httpx raise many kinds; the reader's book must open regardless
        log.warning("book note failed: %s", type(exc).__name__)
        raise HTTPException(status_code=502, detail="no note could be written") from exc
    _log_chat_usage(db, note.usage)
    return {"summary": note.summary, "published": note.published}
