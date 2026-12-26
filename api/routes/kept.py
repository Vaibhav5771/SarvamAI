import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from auth import get_current_user_id
from deps import get_db
from kept_repo import keep_book, list_kept

router = APIRouter(prefix="/kept", tags=["kept"], dependencies=[Depends(get_current_user_id)])


@router.get("")
def kept_books(
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    return list_kept(db, user_id=user_id)


@router.put("")
def write_kept(
    body: dict,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    """{title, author, on_shelf, favourite} -> the same, as stored."""
    title, author = (str(body.get(k) or "").strip() for k in ("title", "author"))
    if not 1 <= len(title) <= 200 or not 1 <= len(author) <= 200:
        raise HTTPException(status_code=400, detail="title and author must be 1 to 200 characters")
    on_shelf, favourite = body.get("on_shelf"), body.get("favourite")
    if not isinstance(on_shelf, bool) or not isinstance(favourite, bool):
        raise HTTPException(status_code=400, detail="on_shelf and favourite must be true or false")
    return keep_book(db, user_id=user_id, title=title, author=author, on_shelf=on_shelf, favourite=favourite)
