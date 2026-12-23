from fastapi import APIRouter, Depends, Query, UploadFile

from auth import get_current_user_id

router = APIRouter(prefix="/books", tags=["books"], dependencies=[Depends(get_current_user_id)])


@router.post("/import")
def import_book(body: dict):
    """{gutenberg_id} -> {book_id}. Stub: P3 wires real Gutenberg ingest."""
    return {"book_id": 1}


@router.post("/upload")
async def upload_book(file: UploadFile):
    """multipart file -> {book_id, job_id}, <=50 pages. Stub: P10 wires Doc AI."""
    return {"book_id": 1, "job_id": "job_fixture_1"}


@router.get("/{book_id}/status")
def book_status(book_id: int):
    return {"state": "ready", "pages_done": 278}


@router.get("/{book_id}/pages")
def book_pages(book_id: int, from_: int = Query(1, alias="from"), to: int = 1):
    return [
        {"page_no": 1, "source_page": "1", "text": "(fixture page text)"},
    ]
