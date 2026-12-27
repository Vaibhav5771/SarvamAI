"""Serves TTS audio by hash, making it first when it was only registered.
Behind auth like every other route (only /health is public) -- an <audio
src=...> tag can't attach the Clerk Bearer token itself, so the frontend
fetches this through apiFetch and plays the bytes as they arrive."""

import logging
import sqlite3
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from sarvamai.core.api_error import ApiError

import narration
import speech
from auth import get_current_user_id
from cost import log_usage, within_budget
from deps import get_db

router = APIRouter(prefix="/audio", tags=["audio"], dependencies=[Depends(get_current_user_id)])
log = logging.getLogger(__name__)


@router.get("/{hash_}")
def get_audio(hash_: str, db: sqlite3.Connection = Depends(get_db)):
    clip = db.execute("SELECT * FROM audio WHERE hash = ?", (hash_,)).fetchone()
    if clip is None:
        raise HTTPException(status_code=404, detail="audio not found")
    if Path(clip["path"]).exists():
        return FileResponse(clip["path"], media_type="audio/wav")
    is_book = narration.is_narration(clip)
    if not within_budget(db) or (is_book and narration.allowance_left(db) < len(clip["text"])):
        raise HTTPException(status_code=429, detail="allowance")  # what was made before still plays
    try:
        pieces = speech.stream(clip)
    except Exception as exc:  # noqa: BLE001 - whatever went wrong, the browser has its own voice to fall back on
        log.warning("speech failed: %s", type(exc).__name__)
        status = exc.status_code if isinstance(exc, ApiError) and exc.status_code in (402, 429) else 502
        raise HTTPException(status_code=status, detail="text to speech failed") from None
    log_usage(db, service=narration.SERVICE if is_book else "text-to-speech", unit_type="chars", units=len(clip["text"]))
    return StreamingResponse(pieces, media_type="audio/wav")
