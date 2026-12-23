"""Saaras STT (transcribe) + Bulbul TTS (convert), with a persistent audio
cache keyed on hash(text, speaker, language_code) so a repeated answer never
pays for synthesis twice (P9's spaced re-ask leans on this same cache).

TTS_ENGINE=device (the dev default) or a 402/429 from Sarvam both return
{"engine": "device", ...} with no audio_url -- the caller falls back to the
browser's own speechSynthesis instead of going silent.
"""

import base64
import hashlib
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from sarvamai import SarvamAI
from sarvamai.core.api_error import ApiError

import config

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

_client: SarvamAI | None = None


def _get_client() -> SarvamAI:
    global _client
    if _client is None:
        _client = SarvamAI(api_subscription_key=config.SARVAM_API_KEY)
    return _client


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
