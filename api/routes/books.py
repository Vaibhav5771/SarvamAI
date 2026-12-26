import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile

from auth import get_current_user_id
from books_repo import get_book, get_pages, list_books
from deps import get_db
from narration import begins
from progress_repo import get_progress, list_progress, save_progress
from seed import import_gutenberg_book

router = APIRouter(prefix="/books", tags=["books"], dependencies=[Depends(get_current_user_id)])


@router.get("")
def books_shelf(
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    """Not in the frozen contract — P3's shelf needs a listing route the
    contract never specified. Added as the smallest fix for that gap.
    `progress` is the reader's real bookmark (null until they open the book)."""
    progress = list_progress(db, user_id=user_id)
    return [
        {
            "book_id": b["id"],
            "title": b["title"],
            "source": b["source"],
            "n_pages": b["n_pages"],
            "begins": begins(b["title"]),
            "progress": progress.get(b["id"]),
        }
        for b in list_books(db)
    ]


@router.get("/{book_id}/progress")
def read_progress(
    book_id: int,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    if get_book(db, book_id) is None:
        raise HTTPException(status_code=404, detail="book not found")
    return get_progress(db, user_id=user_id, book_id=book_id)


@router.put("/{book_id}/progress")
def write_progress(
    book_id: int,
    body: dict,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    book = get_book(db, book_id)
    if book is None:
        raise HTTPException(status_code=404, detail="book not found")
    page = body.get("page")
    if isinstance(page, bool) or not isinstance(page, int) or not 1 <= page <= (book["n_pages"] or 0):
        raise HTTPException(status_code=400, detail="page must be within the book")
    return save_progress(db, user_id=user_id, book_id=book_id, page=page)


@router.post("/import")
def import_book(body: dict, db: sqlite3.Connection = Depends(get_db)):
    """{gutenberg_id} -> {book_id}. Synchronous: Gutenberg plain-text fetches
    are fast enough that a job/polling pattern (like P10's Doc AI) is overkill."""
    gutenberg_id = body["gutenberg_id"]
    book_id = import_gutenberg_book(db, gutenberg_id, title=f"Gutenberg #{gutenberg_id}")
    return {"book_id": book_id}


@router.post("/upload")
async def upload_book(file: UploadFile):
    """multipart file -> {book_id, job_id}, <=50 pages. Stub: P10 wires Doc AI."""
    return {"book_id": 1, "job_id": "job_fixture_1"}


@router.get("/{book_id}/status")
def book_status(book_id: int, db: sqlite3.Connection = Depends(get_db)):
    book = get_book(db, book_id)
    if book is None:
        raise HTTPException(status_code=404, detail="book not found")
    return {"state": "ready", "pages_done": book["n_pages"]}


@router.get("/{book_id}/pages")
def book_pages(
    book_id: int,
    from_: int = Query(1, alias="from"),
    to: int = Query(50),
    db: sqlite3.Connection = Depends(get_db),
):
    if get_book(db, book_id) is None:
        raise HTTPException(status_code=404, detail="book not found")
    return get_pages(db, book_id, from_, to)
