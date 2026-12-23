from fastapi import APIRouter, Depends

from auth import get_current_user_id

router = APIRouter(prefix="/books", tags=["ask"], dependencies=[Depends(get_current_user_id)])


@router.post("/{book_id}/ask")
def ask(book_id: int, body: dict):
    """{audio|text, lang, at_page, selected_text?} -> grounded answer.

    Stub: P5 wires retrieve -> gate.py (B1) -> chat; grounding is always
    'from_book' here since there's no real retrieval yet to refuse against.
    """
    return {
        "turn_id": 1,
        "grounding": "from_book",
        "answer": "(fixture answer)",
        "citations": [{"page_no": 1, "text": "(fixture citation)"}],
        "turn_back": "(fixture turn-back question)",
        "audio_url": None,
    }
