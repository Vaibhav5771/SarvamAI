import asyncio
import base64
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

import speech
from db import init_db
from routes.audio import get_audio


def test_same_text_is_synthesized_once(tmp_path, monkeypatch):
    calls = []

    def convert(**kwargs):
        calls.append(kwargs)
        return SimpleNamespace(audios=[base64.b64encode(b"wav").decode()])

    fake = SimpleNamespace(text_to_speech=SimpleNamespace(convert=convert))
    monkeypatch.setattr(speech, "_get_client", lambda: fake)
    monkeypatch.setattr(speech, "AUDIO_DIR", tmp_path)
    monkeypatch.setattr(speech.config, "TTS_ENGINE", "sarvam")
    conn = init_db(tmp_path / "t.db")

    first = speech.synthesize(conn, text="नमस्ते", language_code="hi-IN")
    second = speech.synthesize(conn, text="नमस्ते", language_code="hi-IN")

    assert len(calls) == 1
    assert (first["billed_chars"], second["billed_chars"]) == (6, 0)


def test_exhausted_credits_fall_back_to_device(tmp_path, monkeypatch):
    def convert(**kwargs):
        raise speech.ApiError(status_code=402)

    fake = SimpleNamespace(text_to_speech=SimpleNamespace(convert=convert))
    monkeypatch.setattr(speech, "_get_client", lambda: fake)
    monkeypatch.setattr(speech.config, "TTS_ENGINE", "sarvam")

    result = speech.synthesize(init_db(tmp_path / "t.db"), text="hi", language_code="en-IN")

    assert result["engine"] == "device"


async def _read(response):
    return b"".join([piece async for piece in response.body_iterator])


def _streaming(monkeypatch, tmp_path, pieces):
    calls = []

    def convert_stream(**kwargs):
        calls.append(kwargs)
        yield from pieces()

    monkeypatch.setattr(speech, "_get_client", lambda: SimpleNamespace(text_to_speech=SimpleNamespace(convert_stream=convert_stream)))
    monkeypatch.setattr(speech, "AUDIO_DIR", tmp_path)
    monkeypatch.setattr(speech.config, "TTS_ENGINE", "sarvam")
    return calls


def test_a_registered_clip_is_made_and_charged_once_when_asked_for(tmp_path, monkeypatch):
    calls = _streaming(monkeypatch, tmp_path, lambda: iter([b"RIFF", b"sound"]))
    conn = init_db(tmp_path / "t.db")
    url = speech.register(conn, text="hello", language_code="en-IN")["audio_url"]
    assert calls == []  # promised, not made
    hash_ = url.rsplit("/", 1)[1]

    first = asyncio.run(_read(get_audio(hash_, conn)))
    second = get_audio(hash_, conn)

    assert first == b"RIFFsound"
    assert Path(second.path).read_bytes() == b"RIFFsound"
    assert len(calls) == 1
    charged = conn.execute("SELECT units FROM usage_log WHERE service = 'text-to-speech'").fetchall()
    assert [r["units"] for r in charged] == [5]


def test_a_broken_off_stream_is_not_kept(tmp_path, monkeypatch):
    _streaming(monkeypatch, tmp_path, lambda: iter([b"RIFF", b"more", b"rest"]))
    conn = init_db(tmp_path / "t.db")
    speech.register(conn, text="hello", language_code="en-IN")
    pieces = speech.stream(conn.execute("SELECT * FROM audio").fetchone())
    next(pieces)
    pieces.close()  # the reader hung up

    assert not list(tmp_path.glob("*.wav")) and not list(tmp_path.glob("*.part"))


def test_exhausted_credits_are_said_before_any_sound(tmp_path, monkeypatch):
    def broke():
        raise speech.ApiError(status_code=402)
        yield  # pragma: no cover

    _streaming(monkeypatch, tmp_path, broke)
    conn = init_db(tmp_path / "t.db")
    url = speech.register(conn, text="hello", language_code="en-IN")["audio_url"]

    with pytest.raises(HTTPException) as refused:
        get_audio(url.rsplit("/", 1)[1], conn)

    assert refused.value.status_code == 402
    assert conn.execute("SELECT COUNT(*) FROM usage_log").fetchone()[0] == 0


def test_the_device_engine_promises_no_sound(tmp_path, monkeypatch):
    monkeypatch.setattr(speech.config, "TTS_ENGINE", "device")
    promised = speech.register(init_db(tmp_path / "t.db"), text="hi", language_code="en-IN")
    assert (promised["engine"], promised["audio_url"]) == ("device", None)
