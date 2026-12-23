from fastapi import APIRouter, Depends

from auth import get_current_user_id

router = APIRouter(prefix="/books", tags=["reply"], dependencies=[Depends(get_current_user_id)])


@router.post("/{book_id}/reply")
def reply(book_id: int, body: dict):
    """{audio|text, turn_id} -> score + verdict. Stub: P7 wires score.py."""
    return {
        "score": 0.5,
        "verdict_text": "(fixture verdict)",
        "memory_delta": None,
        "due_at": None,
    }
