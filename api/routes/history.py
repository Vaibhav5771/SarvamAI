from fastapi import APIRouter, Depends

from auth import get_current_user_id

router = APIRouter(prefix="/books", tags=["history"], dependencies=[Depends(get_current_user_id)])


@router.get("/{book_id}/memory")
def memory(book_id: int):
    """Stub: P7/P8 write real rows from confident turns."""
    return [{"fact": "(fixture fact)", "confidence": 0.9, "page": 1}]


@router.get("/{book_id}/history")
def history(book_id: int, type: str | None = None, q: str | None = None):
    """Stub: P8 wires the real filterable archive."""
    return [
        {
            "turn_id": 1,
            "ts": "2026-01-01T00:00:00Z",
            "question": "(fixture question)",
            "answer": "(fixture answer)",
            "pages": [1],
            "score": 0.5,
        }
    ]


@router.get("/{book_id}/due")
def due(book_id: int):
    """Stub: P9 wires the real spaced re-ask scheduler."""
    return [{"turn_id": 1, "page": 1, "question": "(fixture due question)"}]
