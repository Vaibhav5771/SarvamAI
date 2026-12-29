import sqlite3

from fastapi import APIRouter, Depends, HTTPException
from sarvamai.core.api_error import ApiError

from answer import LANGUAGE_NAMES
from auth import get_current_user_id
from books_repo import list_books
from deps import can_spend, get_db
from intent import BODIES
from hall_guide import SPOTS, handle_hall_talk, places
from routes.talk import LONGEST

router = APIRouter(prefix="/hall", tags=["hall"], dependencies=[Depends(get_current_user_id)])


def _language(lang: object) -> str:
    if not isinstance(lang, str) or lang not in LANGUAGE_NAMES:
        raise HTTPException(status_code=400, detail=f"lang must be one of {', '.join(LANGUAGE_NAMES)}")
    return lang


@router.get("/places")
def hall_places(lang: str = "en-IN", db: sqlite3.Connection = Depends(get_db)):
    """What Smriti says at each place of the hall -> {place: {line, short, audio_url, ...}}"""
    return places(db, _language(lang))


@router.post("/talk", dependencies=[Depends(can_spend)])
def hall_talk(body: dict, user_id: str = Depends(get_current_user_id), db: sqlite3.Connection = Depends(get_db)):
    """{text, lang, at, seeing?, earlier?: [question, answer]} -> whatever the remark called for.
    Nothing is stored, so the page itself brings the last exchange along."""
    text = str(body.get("text") or "").strip()
    if not 1 <= len(text) <= LONGEST:
        raise HTTPException(status_code=400, detail=f"text must be 1 to {LONGEST} characters")
    lang = _language(body.get("lang"))
    at = body.get("at")
    if at not in SPOTS:
        raise HTTPException(status_code=400, detail="no such place")
    seeing = body.get("seeing")
    if seeing is not None and not (isinstance(seeing, str) and seeing in BODIES):
        raise HTTPException(status_code=400, detail="no such planet")
    earlier = body.get("earlier")
    if earlier is not None and not (isinstance(earlier, list) and len(earlier) == 2 and all(isinstance(e, str) and len(e) <= LONGEST for e in earlier)):
        raise HTTPException(status_code=400, detail="earlier must be a question and its answer")
    own = [(b["title"], b["author"]) for b in list_books(db, user_id) if b["on_shelf"]]
    try:
        return handle_hall_talk(db, text=text, lang=lang, at=at, earlier=(earlier[0], earlier[1]) if earlier else None, own=own, seeing=seeing)
    except ApiError as exc:
        status = exc.status_code if exc.status_code in (402, 429) else 502
        raise HTTPException(status_code=status, detail="Sarvam didn't answer") from exc
