"""Saaras STT (transcribe) + Bulbul TTS (convert), with a persistent audio
cache keyed on hash(text, speaker, language_code) so a repeated answer never
pays for synthesis twice (P9's spaced re-ask leans on this same cache).

TTS_ENGINE=device (the dev default) or a 402/429 from Sarvam both return
{"engine": "device", ...} with no audio_url -- the caller falls back to the
browser's own speechSynthesis instead of going silent.
"""

import base64
import hashlib
import os
import sqlite3
import tempfile
from collections.abc import Iterator
from datetime import datetime, timezone
from pathlib import Path

from sarvamai.core.api_error import ApiError

import config
from sarvam import get_client as _get_client

AUDIO_DIR = Path(__file__).resolve().parent / "data" / "audio"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

STT_MODEL = "saaras:v4"
TTS_MODEL = "bulbul:v4-flash"

# v3 short names (shubh, ishita, ...) 400 on v4-flash -- these three personas
# are the only ones P6 needs (plan: hi-IN/mr-IN/en-IN).
SPEAKERS = {
    "hi-IN": "aparna_hi_customer",
    "mr-IN": "ishita_mr_conversational",
    "en-IN": "simran_en_customer",
}

def transcribe(audio_bytes: bytes, *, language_code: str | None = None) -> dict:
    """Returns {"transcript", "language_code"}. REST caps at 30s; the
    frontend hard-stops recording at 20s before this is ever called."""
    kwargs: dict = {"model": STT_MODEL, "mode": "transcribe", "input_audio_codec": "webm"}
    if language_code:
        kwargs["language_code"] = language_code
    response = _get_client().speech_to_text.transcribe(
        file=("audio.webm", audio_bytes, "audio/webm"), **kwargs
    )
    return {
        "transcript": response.transcript,
        "language_code": response.language_code or language_code or "hi-IN",
    }


def speaker_for(language_code: str) -> str:
    return SPEAKERS.get(language_code, SPEAKERS["hi-IN"])


def _audio_hash(text: str, speaker: str, language_code: str) -> str:
    return hashlib.sha256(f"{text}|{speaker}|{language_code}".encode()).hexdigest()


def _cached_path(conn: sqlite3.Connection, hash_: str) -> Path | None:
    row = conn.execute("SELECT path FROM audio WHERE hash = ?", (hash_,)).fetchone()
    if row:
        path = Path(row["path"])
        if path.exists():
            return path
    return None


def synthesize(conn: sqlite3.Connection, *, text: str, language_code: str) -> dict:
    """Returns {"engine": "sarvam"|"device", "audio_url": str|None, "text":
    str, "billed_chars": int}. Checks the cache before ever calling Sarvam,
    so an identical (text, speaker, language) triple is billed at most once."""
    speaker = speaker_for(language_code)
    hash_ = _audio_hash(text, speaker, language_code)

    if _cached_path(conn, hash_):
        return {"engine": "sarvam", "audio_url": f"/audio/{hash_}", "text": text, "billed_chars": 0}

    if config.TTS_ENGINE != "sarvam":
        return {"engine": "device", "audio_url": None, "text": text, "billed_chars": 0}

    try:
        response = _get_client().text_to_speech.convert(
            text=text,
            language_code=language_code,
            model=TTS_MODEL,
            speaker=speaker,
            enable_preprocessing=True,
        )
    except ApiError as exc:
        if exc.status_code in (402, 429):
            return {"engine": "device", "audio_url": None, "text": text, "billed_chars": 0}
        raise

    audio_bytes = base64.b64decode(response.audios[0])
    path = AUDIO_DIR / f"{hash_}.wav"
    path.write_bytes(audio_bytes)
    conn.execute(
        "INSERT OR REPLACE INTO audio (hash, text, speaker, language_code, path, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (hash_, text, speaker, language_code, str(path), datetime.now(timezone.utc).isoformat()),
    )
    conn.commit()
    return {"engine": "sarvam", "audio_url": f"/audio/{hash_}", "text": text, "billed_chars": len(text)}


def is_kept(conn: sqlite3.Connection, *, text: str, language_code: str, speaker: str) -> bool:
    """Has this been made already, so that hearing it is free?"""
    return _cached_path(conn, _audio_hash(text, speaker, language_code)) is not None


def register(conn: sqlite3.Connection, *, text: str, language_code: str, speaker: str | None = None) -> dict:
    """Same answer as synthesize(), but the sound is only made when somebody
    asks for its address (stream()). A clip nobody hears costs nothing."""
    speaker = speaker or speaker_for(language_code)
    hash_ = _audio_hash(text, speaker, language_code)
    if config.TTS_ENGINE != "sarvam" and not _cached_path(conn, hash_):
        return {"engine": "device", "audio_url": None, "text": text, "billed_chars": 0}
    conn.execute(
        "INSERT OR IGNORE INTO audio (hash, text, speaker, language_code, path, created_at) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (hash_, text, speaker, language_code, str(AUDIO_DIR / f"{hash_}.wav"),
         datetime.now(timezone.utc).isoformat()),
    )
    conn.commit()
    return {"engine": "sarvam", "audio_url": f"/audio/{hash_}", "text": text, "billed_chars": 0}


def stream(clip: sqlite3.Row) -> Iterator[bytes]:
    """Makes a registered clip, passing the WAV on as it arrives and keeping a
    copy. The first piece is waited for here, so a refusal from Sarvam raises
    before any response has begun."""
    pieces = iter(
        _get_client().text_to_speech.convert_stream(
            text=clip["text"],
            language_code=clip["language_code"],
            model=TTS_MODEL,
            speaker=clip["speaker"],
            enable_preprocessing=True,
            output_audio_codec="wav",
            request_options={"max_retries": 0},  # the reader is waiting; the device voice is ready
        )
    )
    return _keep(next(pieces), pieces, Path(clip["path"]))


def _keep(first: bytes, rest: Iterator[bytes], path: Path) -> Iterator[bytes]:
    """The copy takes its real name only once it is whole."""
    fd, part = tempfile.mkstemp(dir=path.parent, suffix=".part")
    try:
        with os.fdopen(fd, "wb") as out:
            out.write(first)
            yield first
            for piece in rest:
                out.write(piece)
                yield piece
        try:
            os.replace(part, path)
        except OSError:  # Windows, while another reader has the same clip open: theirs is as good
            pass
    finally:
        Path(part).unlink(missing_ok=True)


def warm_not_found_cache(conn: sqlite3.Connection, texts: dict[str, str]) -> None:
    """Pre-synthesizes the not_found refusal clip once per language at boot,
    so the live gate path (B1) only ever hits the cache and genuinely never
    calls Sarvam TTS on a refusal. Skipped under TTS_ENGINE=device -- the
    live path wasn't going to call Sarvam either way, so there's nothing to
    pre-pay for."""
    if config.TTS_ENGINE != "sarvam":
        return
    for language_code, text in texts.items():
        try:
            synthesize(conn, text=text, language_code=language_code)
        except ApiError as exc:  # never block boot on a warm up
            print(f"refusal clip warm up failed for {language_code}: {exc.status_code}")
