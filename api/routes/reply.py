import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from auth import get_current_user_id, readable_book
from deps import can_spend, get_db
from reply_service import handle_reply
from turns_repo import get_turn
from voice_input import read_input

router = APIRouter(prefix="/books", tags=["reply"], dependencies=[Depends(readable_book)])


@router.post("/{book_id}/reply", dependencies=[Depends(can_spend)])
def reply(
    book_id: int,
    body: dict,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    """{audio|text, turn_id, lang} -> score + verdict (P7)."""
    turn = get_turn(db, body.get("turn_id"), user_id=user_id, book_id=book_id)
    if turn is None or not turn["turn_back"]:
        raise HTTPException(status_code=404, detail="no question to reply to")
    text, lang = read_input(db, body, turn_id=turn["id"])
    return handle_reply(db, turn=turn, reply=text, lang=lang)
