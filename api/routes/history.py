import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from auth import get_current_user_id, readable_book
from deps import get_db
from memory_repo import correct_memory, forget_memory, list_memory
from turns_repo import list_turns

router = APIRouter(prefix="/books", tags=["history"], dependencies=[Depends(readable_book)])


@router.get("/{book_id}/memory")
def memory(
    book_id: int,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    return list_memory(db, user_id=user_id, book_id=book_id)


@router.patch("/{book_id}/memory/{memory_id}")
def edit_memory(
    book_id: int,
    memory_id: int,
    body: dict,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    fact = str(body.get("fact") or "").strip()
    if not fact or len(fact) > 500:
        raise HTTPException(status_code=400, detail="fact must be 1 to 500 characters")
    if not correct_memory(db, memory_id, user_id=user_id, book_id=book_id, fact=fact):
        raise HTTPException(status_code=404, detail="memory not found")
    return {"ok": True}


@router.delete("/{book_id}/memory/{memory_id}")
def delete_memory(
    book_id: int,
    memory_id: int,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    if not forget_memory(db, memory_id, user_id=user_id, book_id=book_id):
        raise HTTPException(status_code=404, detail="memory not found")
    return {"ok": True}


@router.get("/{book_id}/history")
def history(
    book_id: int,
    type: str | None = None,
    q: str | None = None,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    return list_turns(db, user_id=user_id, book_id=book_id, kind=type, q=q)


@router.get("/{book_id}/due")
def due(book_id: int):
    """Stub: P9 wires the real spaced re-ask scheduler."""
    return [{"turn_id": 1, "page": 1, "question": "(fixture due question)"}]
