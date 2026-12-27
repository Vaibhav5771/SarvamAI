import asyncio
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

import config
from routes import listen

HERE = {"origin": config.WEB_ORIGIN}
HELLO = {"token": "t", "book_id": 1, "lang": "hi-IN"}


class _Saaras:
    """Hears one word in every piece of sound."""

    def __init__(self):
        self.events = asyncio.Queue()
        self.languages = []

    async def send_realtime_audio_input(self, message):
        await self.events.put(SimpleNamespace(event="transcript.partial", text="word"))

    async def send_realtime_config_update(self, message):
        self.languages.append(message.language_code)
        await self.events.put(SimpleNamespace(event="transcript.final", text=message.language_code))

    async def send_realtime_ping(self, message):
        pass

    async def __aiter__(self):
        while True:
            yield await self.events.get()


@pytest.fixture
def ear(monkeypatch):
    logged = []

    @asynccontextmanager
    async def connect(book, lang):
        yield _Saaras()

    monkeypatch.setattr(listen, "_connect", connect)
    monkeypatch.setattr(listen, "_admit", lambda hello: {"title": "B"} if hello.get("token") == "t" else None)
    monkeypatch.setattr(listen, "_log_seconds", logged.append)
    monkeypatch.setattr(listen, "_can_spend", lambda: True, raising=False)
    monkeypatch.setattr(listen.sarvam, "warm", lambda: None)
    app = FastAPI()
    app.include_router(listen.router)
    return TestClient(app), logged


@pytest.mark.parametrize("headers", [{"origin": "https://elsewhere.example"}, {}])
def test_another_sites_page_is_turned_away(ear, headers):
    with pytest.raises(WebSocketDisconnect), ear[0].websocket_connect("/listen", headers=headers) as ws:
        ws.receive_json()


@pytest.mark.parametrize("hello", [{**HELLO, "token": "wrong"}, {}, []])
def test_a_bad_first_message_is_turned_away(ear, hello):
    with ear[0].websocket_connect("/listen", headers=HERE) as ws:
        ws.send_json(hello)
        with pytest.raises(WebSocketDisconnect) as closed:
            ws.receive_json()
    assert closed.value.code == 1008


def test_sound_comes_back_as_words_and_is_paid_for_after_a_sudden_end(ear):
    client, logged = ear
    with client.websocket_connect("/listen", headers=HERE) as ws:
        ws.send_json(HELLO)
        ws.send_bytes(bytes(3200))
        assert ws.receive_json() == {"event": "partial", "text": "word"}
        ws.send_bytes(bytes(16_001))  # too much at once: dropped, and not paid for
        ws.send_text("not json")
        ws.send_json({"lang": "xx"})
        ws.send_json({"lang": "mr-IN"})
        assert ws.receive_json() == {"event": "final", "text": "mr-IN"}
    assert logged == [3200]


def test_a_long_silence_ends_the_call(ear, monkeypatch):
    monkeypatch.setattr(listen, "SILENCE_S", 0.05)
    with ear[0].websocket_connect("/listen", headers=HERE) as ws:
        ws.send_json(HELLO)
        assert ws.receive_json() == {"event": "idle"}


def test_a_long_call_is_paid_for_as_it_goes_and_ends_when_the_day_is_spent(ear, monkeypatch):
    client, logged = ear
    monkeypatch.setattr(listen, "BILL_S", 0.05, raising=False)
    monkeypatch.setattr(listen, "TICK_S", 0.01, raising=False)
    monkeypatch.setattr(listen, "_can_spend", lambda: not logged)
    with client.websocket_connect("/listen", headers=HERE) as ws:
        ws.send_json(HELLO)
        ws.send_bytes(bytes(3200))
        assert ws.receive_json() == {"event": "partial", "text": "word"}
        assert ws.receive_json() == {"event": "spent"}
    assert logged == [3200]  # and not once more at the end
