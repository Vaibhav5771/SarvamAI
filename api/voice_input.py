"""Reads what the user said from a request body: typed text, or base64 webm
audio run through Saaras. Shared by /ask and /reply."""

import base64
import sqlite3

from fastapi import HTTPException
from sarvamai.core.api_error import ApiError

import speech
from cost import log_usage


def read_input(
    db: sqlite3.Connection, body: dict, *, turn_id: int | None = None
) -> tuple[str, str]:
    """Returns (text, language_code)."""
    lang = body.get("lang") or "hi-IN"
    if body.get("text"):
        return body["text"], lang

    audio_b64 = body.get("audio")
    if not audio_b64:
        raise HTTPException(status_code=400, detail="text or audio is required")
    try:
        audio_bytes = base64.b64decode(audio_b64, validate=True)
    except ValueError:
        raise HTTPException(status_code=400, detail="audio is not valid base64") from None
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="empty audio")

    try:
        heard = speech.transcribe(audio_bytes, language_code=lang)
    except ApiError as exc:
        status = exc.status_code if exc.status_code in (402, 429) else 502
        raise HTTPException(status_code=status, detail="speech to text failed") from None
    if body.get("duration_s"):
        log_usage(
            db, service="speech-to-text", unit_type="seconds",
            units=body["duration_s"], turn_id=turn_id,
        )
    if not heard["transcript"]:
        raise HTTPException(status_code=400, detail="could not transcribe audio")
    return heard["transcript"], heard["language_code"] or lang
