"""The ear of a call. The browser's microphone comes in as 16 kHz 16-bit mono,
goes on to Saaras, and what it hears comes back as it is heard. It only
listens: what was said is answered over HTTP by /books/{id}/talk."""

import asyncio
import base64
import json
import logging

import httpx
from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from sarvamai import (
    AsyncSarvamAI,
    RealtimeAudioInput,
    RealtimeConfigUpdate,
    RealtimePing,
)

import config
import sarvam
from auth import user_id_of
from books_repo import get_book, may_read
from cost import log_usage, within_budget
from db import get_connection
from hall_guide import BOOKS
from personas import persona_for

router = APIRouter(tags=["listen"])
log = logging.getLogger(__name__)

LANGUAGES = ("hi-IN", "mr-IN", "en-IN")
BYTES_PER_SECOND = 32_000
LONGEST_CHUNK = 16_000  # half a second: Saaras refuses more in one piece
HELLO_S = 10
PING_S = 20  # Saaras hangs up after 60 s without sound, and a muted reader sends none
SILENCE_S = 90  # an open microphone costs money
BILL_S = 60  # so that a long call can't outrun the limit of the day
TICK_S = 1
END_OF_TURN_MS = 700

EVENTS = {
    "session.begin": "ready",
    "vad.speech_start": "speech_start",
    "vad.speech_end": "speech_end",
    "transcript.partial": "partial",
    "transcript.final": "final",
}


HALL = ["Smriti", *(genre.capitalize() for genre in BOOKS)]


def _admit(hello: dict) -> list[str] | None:
    """The words most likely to be misheard in this call, or None when they may not make it."""
    db = get_connection(config.DATABASE_PATH)
    try:
        user_id = user_id_of(httpx.Request("GET", config.WEB_ORIGIN, headers={"Authorization": f"Bearer {hello.get('token')}"}), db)
        if hello.get("hall") is True:
            return HALL
        book = get_book(db, int(hello["book_id"]))
        if not may_read(book, user_id):
            return None
        author = book["author"] if book["owner_user_id"] else None
        return [n for n in (book["title"], persona_for(book["title"], author)["name"]) if n and n != "the author"]
    except (HTTPException, KeyError, TypeError, ValueError):
        return None
    finally:
        db.close()


def _log_seconds(sent: int) -> None:
    db = get_connection(config.DATABASE_PATH)
    try:
        log_usage(db, service="speech-to-text", unit_type="seconds", units=sent / BYTES_PER_SECOND)
    finally:
        db.close()


def _can_spend() -> bool:
    db = get_connection(config.DATABASE_PATH)
    try:
        return within_budget(db)
    finally:
        db.close()


def _connect(names: list[str], lang: str):
    return AsyncSarvamAI(api_subscription_key=config.SARVAM_API_KEY).speech_to_text_realtime_streaming.connect(
        language_code=lang,
        model="saaras:v4",
        stream_type="fast",
        silence_duration_ms=str(END_OF_TURN_MS),
        keyterms=json.dumps([n[:64] for n in names]),
    )


@router.websocket("/listen")
async def listen(ws: WebSocket):
    """First message {token, book_id, lang}, or {token, hall: true, lang}, then sound. {lang} changes language."""
    # CORS doesn't cover sockets, so another site's page is turned away here.
    if ws.headers.get("origin") != config.WEB_ORIGIN:
        await ws.close(code=1008)
        return
    await ws.accept()
    try:
        hello = await asyncio.wait_for(ws.receive_json(), HELLO_S)
        names = await run_in_threadpool(_admit, hello) if isinstance(hello, dict) else None
    except WebSocketDisconnect:
        return
    except (TimeoutError, KeyError, ValueError):
        names = None
    if names is None:
        await ws.close(code=1008)
        return

    if not await run_in_threadpool(_can_spend):
        await ws.send_json({"event": "spent"})
        await ws.close()
        return

    warming = asyncio.create_task(run_in_threadpool(sarvam.warm))
    sent = billed = 0
    clock = asyncio.get_running_loop().time
    last_heard = clock()

    async def bill() -> None:
        nonlocal billed
        due, billed = sent - billed, sent
        if due:
            await run_in_threadpool(_log_seconds, due)

    async def from_browser(saaras) -> None:
        nonlocal sent
        while True:
            message = await ws.receive()
            if message["type"] == "websocket.disconnect":
                return
            sound = message.get("bytes")
            if sound:
                if len(sound) <= LONGEST_CHUNK:
                    sent += len(sound)
                    await saaras.send_realtime_audio_input(RealtimeAudioInput(audio=base64.b64encode(sound).decode()))
                continue
            try:
                lang = json.loads(message.get("text") or "{}").get("lang")
            except (ValueError, AttributeError):
                continue
            if lang in LANGUAGES:
                await saaras.send_realtime_config_update(RealtimeConfigUpdate(language_code=lang))

    async def from_saaras(saaras) -> None:
        nonlocal last_heard
        async for event in saaras:
            name = getattr(event, "event", None)
            if name in EVENTS:
                last_heard = clock()
                await ws.send_json({"event": EVENTS[name], "text": getattr(event, "text", None)})
            elif name == "error":
                log.warning("saaras: %s", event.code)
                if event.is_fatal:
                    break
        await ws.send_json({"event": "error"})

    async def watch(saaras) -> None:
        pinged = counted = clock()
        while clock() - last_heard < SILENCE_S:
            await asyncio.sleep(min(TICK_S, SILENCE_S))
            if clock() - pinged >= PING_S:
                pinged = clock()
                await saaras.send_realtime_ping(RealtimePing())
            if clock() - counted >= BILL_S:
                counted = clock()
                await bill()
                if not await run_in_threadpool(_can_spend):
                    await ws.send_json({"event": "spent"})
                    return
        await ws.send_json({"event": "idle"})

    try:
        lang = hello.get("lang")
        async with _connect(names, lang if lang in LANGUAGES else "hi-IN") as saaras:
            jobs = [asyncio.create_task(job(saaras)) for job in (from_browser, from_saaras, watch)]
            try:
                done, _ = await asyncio.wait(jobs, return_when=asyncio.FIRST_COMPLETED)
                for job in done:
                    job.result()
            finally:
                for job in jobs:
                    job.cancel()
                await asyncio.gather(*jobs, return_exceptions=True)
    except WebSocketDisconnect:
        pass
    except Exception as exc:  # noqa: BLE001 - the SDK and websockets raise many kinds; the reader is told once
        log.warning("listening stopped: %s", type(exc).__name__)
        try:
            await ws.send_json({"event": "error"})
        except Exception:  # noqa: BLE001 - they are gone too
            pass
    finally:
        if sent > billed:
            _log_seconds(sent - billed)  # not awaited: a call cut off here would never be counted
        await warming
        try:
            await ws.close()
        except (RuntimeError, WebSocketDisconnect):  # already closed from the other side
            pass
