import base64
from types import SimpleNamespace

import speech
from db import init_db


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
