import gzip
import json
import sqlite3

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request, Response, UploadFile

import uploads
from auth import get_current_user_id, readable_book
from book_form import GENRES
from books_repo import get_pages, known_as, list_books
from deps import can_spend, get_db
from ingest.pdf import Unreadable, open_pdf
from library import RECORDINGS
from narration import begins
from progress_repo import get_progress, list_progress, save_progress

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
            "begins": begins(b),
            "progress": progress.get(b["id"]),
            "own": b["owner_user_id"] is not None,
            "author": b["author"],
            "genre": b["genre"],
            "edition": b["edition"],
            "recorded": known_as(b) in RECORDINGS,
            "about": b["about"],
            "on_shelf": bool(b["on_shelf"]),
            "audiobook": b["owner_user_id"] is None or bool(b["audiobook"]),
        }
        for b in list_books(db, user_id)
    ]


@router.get("/{book_id}/progress", dependencies=[Depends(readable_book)])
def read_progress(
    book_id: int,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    return get_progress(db, user_id=user_id, book_id=book_id)


@router.get("/{book_id}/recording")
def recording(book: dict = Depends(readable_book)):
    """The whole book read out by LibriVox's volunteers -> [{title, seconds, url}]. The sound comes from archive.org,
    never through here. Its parts are the readers' own, not our pages."""
    parts = RECORDINGS.get(known_as(book))
    if not parts:
        raise HTTPException(status_code=404, detail="no recording")
    return [{"title": title, "seconds": seconds, "url": url} for title, seconds, url in parts]


@router.put("/{book_id}/progress")
def write_progress(
    book_id: int,
    body: dict,
    user_id: str = Depends(get_current_user_id),
    book: dict = Depends(readable_book),
    db: sqlite3.Connection = Depends(get_db),
):
    page = body.get("page")
    if isinstance(page, bool) or not isinstance(page, int) or not 1 <= page <= (book["n_pages"] or 0):
        raise HTTPException(status_code=400, detail="page must be within the book")
    return save_progress(db, user_id=user_id, book_id=book_id, page=page)


MOST_BYTES = 40 * 1024 * 1024
LONGEST = {"title": 200, "author": 200, "about": 400}


def _refuse(why: str, status: int = 422) -> HTTPException:
    """The page has the words for each reason, in features/uploads/problems.ts."""
    return HTTPException(status_code=status, detail=why)


@router.post("/upload", status_code=202, dependencies=[Depends(can_spend)])
def upload_book(
    file: UploadFile,
    later: BackgroundTasks,
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    """multipart file -> {book_id, n_pages}. The pages are read afterwards: ask /status."""
    data = file.file.read(MOST_BYTES + 1)
    if len(data) > MOST_BYTES:
        raise _refuse("too_big", 413)
    if uploads.saved_count(db, user_id) >= uploads.MOST_BOOKS:
        raise _refuse("shelf_full", 409)
    try:
        doc = open_pdf(data)
    except Unreadable as exc:
        raise _refuse(str(exc)) from exc
    pages = len(doc)
    book_id = uploads.begin(db, user_id, pages)
    later.add_task(uploads.bind, book_id, doc, file.filename or "")
    return {"book_id": book_id, "n_pages": pages}


def _status(book: dict) -> dict:
    form = {k: book[k] or "" for k in ("title", "author", "genre", "about")}
    return {
        "book_id": book["id"],
        "state": book["state"] or "ready",
        "pages_done": book["pages_done"] or 0 if book["state"] else book["n_pages"],
        "n_pages": book["n_pages"],
        "problem": book["problem"],
        "english": book["lang"] != "other",
        "form": form if book["state"] in ("draft", "saved") else None,
    }


@router.get("/draft")
def draft(user_id: str = Depends(get_current_user_id), db: sqlite3.Connection = Depends(get_db)):
    """The book this reader left on the front desk, or null."""
    book = uploads.draft_of(db, user_id)
    return _status(book) if book else None


@router.get("/{book_id}/status")
def book_status(book: dict = Depends(readable_book)):
    """-> {state: reading|draft|failed|saved, or ready for the library's own, pages_done, n_pages, problem, english, form}"""
    return _status(book)


def _own(book: dict, user_id: str) -> None:
    if book["owner_user_id"] != user_id:
        raise HTTPException(status_code=403, detail="not your book")


@router.put("/{book_id}/form")
def save_form(
    body: dict,
    later: BackgroundTasks,
    book: dict = Depends(readable_book),
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    """{title, author, genre, about, on_shelf, audiobook}: the card of the reader's own book, and where it is kept."""
    _own(book, user_id)
    if book["state"] not in ("draft", "saved"):
        raise _refuse("not_ready", 409)
    if book["state"] == "draft" and uploads.saved_count(db, user_id) >= uploads.MOST_BOOKS:
        raise _refuse("shelf_full", 409)
    form = {k: " ".join(str(body.get(k) or "").split()) for k in LONGEST}
    if not form["title"] or not form["author"] or any(len(form[k]) > most for k, most in LONGEST.items()):
        raise HTTPException(status_code=400, detail="title and author must be 1 to 200 characters, about at most 400")
    if body.get("genre") not in GENRES:
        raise HTTPException(status_code=400, detail=f"genre must be one of {', '.join(GENRES)}")
    kept = {k: body.get(k) for k in ("on_shelf", "audiobook")}
    if not all(isinstance(v, bool) for v in kept.values()) or not any(kept.values()):
        raise HTTPException(status_code=400, detail="on_shelf and audiobook must be true or false, and one of them true")
    if kept["audiobook"] and book["lang"] != "en":
        raise _refuse("not_english")
    saved = uploads.save(db, book["id"], **form, genre=body["genre"], **{k: int(v) for k, v in kept.items()})
    later.add_task(uploads.make_searchable, book["id"])
    return _status(saved)


@router.delete("/{book_id}", status_code=204)
def remove_book(
    book: dict = Depends(readable_book),
    user_id: str = Depends(get_current_user_id),
    db: sqlite3.Connection = Depends(get_db),
):
    _own(book, user_id)
    uploads.remove(db, book["id"], user_id)


@router.get("/{book_id}/pages", dependencies=[Depends(readable_book)])
def book_pages(
    request: Request,
    book_id: int,
    from_: int = Query(1, alias="from"),
    to: int = Query(50),
    db: sqlite3.Connection = Depends(get_db),
):
    """A whole book goes out at once, and the server's free traffic is 1 GB a month: so it is sent small."""
    pages = get_pages(db, book_id, from_, to)
    if len(pages) < 50 or "gzip" not in request.headers.get("accept-encoding", ""):
        return pages
    body = gzip.compress(json.dumps(pages, ensure_ascii=False).encode(), 6)
    return Response(body, media_type="application/json", headers={"Content-Encoding": "gzip", "Vary": "Accept-Encoding"})
