import logging
import sqlite3

from fastapi import APIRouter, Depends, HTTPException
from sarvamai.core.api_error import ApiError

import config
import narration
from answer import AnswerParseError
from ask_service import _log_chat_usage
from auth import readable_book
from cost import within_budget
from deps import get_db

router = APIRouter(prefix="/books", tags=["narration"], dependencies=[Depends(readable_book)])
log = logging.getLogger(__name__)


@router.get("/{book_id}/narration/{page_no}")
def narrated_page(book_id: int, page_no: int, lang: str = "en-IN", book: dict = Depends(readable_book), db: sqlite3.Connection = Depends(get_db)):
    """-> {page_no, n_pages, clips: [{audio_url, chars, saved}], prev, next, next_saved}.
    page_no is the page itself, or the next one with something to read out; 0 asks
    for the beginning. No
    sound is made here; a page not yet in `lang` is translated once and kept."""
    if lang not in narration.VOICES:
        raise HTTPException(status_code=400, detail=f"lang must be one of {', '.join(narration.VOICES)}")
    if config.TTS_ENGINE != "sarvam":
        raise HTTPException(status_code=503, detail="narration is switched off")
    found = narration.find_page(db, book_id, page_no)
    if found is None:
        raise HTTPException(status_code=404, detail="nothing left to read out")

    text = narration.words(db, book_id, found, lang)
    if text is None:
        if not within_budget(db):
            raise HTTPException(status_code=429, detail="allowance")
        try:
            made = narration.translate(book["title"], narration.original(db, book_id, found), lang)
        except AnswerParseError as exc:
            _log_chat_usage(db, exc.usage)  # it was billed all the same
            log.warning("page translation unusable: %s", exc)
            raise HTTPException(status_code=502, detail="the page could not be translated") from exc
        except Exception as exc:  # noqa: BLE001 - the SDK and httpx raise many kinds; the listener can try again
            log.warning("page translation failed: %s", type(exc).__name__)
            status = exc.status_code if isinstance(exc, ApiError) and exc.status_code in (402, 429) else 502
            raise HTTPException(status_code=status, detail="the page could not be translated") from exc
        _log_chat_usage(db, made.usage)
        narration.keep_translation(db, book_id, found, lang, made.text)
        text = narration.words(db, book_id, found, lang)
    return narration.page(db, book_id, found, lang, text)
