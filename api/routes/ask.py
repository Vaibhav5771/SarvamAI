import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from ask_service import handle_ask
from auth import get_current_user_id
from books_repo import get_book
from deps import get_db

router = APIRouter(prefix="/books", tags=["ask"], dependencies=[Depends(get_current_user_id)])


@router.post("/{book_id}/ask")
def ask(
    book_id: int,
    body: dict,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    """{text, lang, at_page, selected_text?} -> grounded answer (B1/B2).
    {audio, ...} isn't handled yet -- voice input is P6."""
    if get_book(db, book_id) is None:
        raise HTTPException(status_code=404, detail="book not found")

    question = body.get("text")
    if not question:
        raise HTTPException(status_code=400, detail="text is required (voice input is P6)")

    return handle_ask(
        db,
        user_id=user_id,
        book_id=book_id,
        question=question,
        at_page=body.get("at_page"),
        selected_text=body.get("selected_text"),
    )
