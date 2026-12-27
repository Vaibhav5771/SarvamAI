"""The day's limit on what Sarvam may cost, for all readers together."""

from types import SimpleNamespace as NS

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import config
import cost
from auth import get_current_user_id
from books_repo import insert_book
from cost import log_usage
from db import get_connection, init_db
from deps import get_db
from routes import ask, audio, books, hall, listen, narration, notes, reply, talk

HERE = {"origin": config.WEB_ORIGIN}


@pytest.fixture
def day(tmp_path, monkeypatch):
    """The app on a day with a limit of ₹1. day.spend(rupees) puts it on the ledger. Nothing here may reach Sarvam."""
    path = tmp_path / "app.db"
    conn = init_db(path)
    conn.execute("INSERT INTO users VALUES ('u1', '')")
    insert_book(conn, title="Any Book", source="gutenberg", pages=["All states are one of two kinds."] * 3)
    conn.commit()
    monkeypatch.setattr(config, "DATABASE_PATH", str(path))
    monkeypatch.setattr(config, "DAILY_SPEND_INR", 1.0, raising=False)
    monkeypatch.setattr(config, "TTS_ENGINE", "sarvam")

    def refuse():
        raise AssertionError("Sarvam was asked")

    for module in ("sarvam.get_client", "speech._get_client", "narration._get_client", "embed._get_client"):
        monkeypatch.setattr(module, refuse)
    app = FastAPI()
    for r in (books, ask, reply, talk, hall, notes, narration, audio):
        app.include_router(r.router)

    def db():
        c = get_connection(path)
        try:
            yield c
        finally:
            c.close()

    app.dependency_overrides[get_db] = db
    app.dependency_overrides[get_current_user_id] = lambda: "u1"
    per_char = cost.PRICE_INR_PER_UNIT[("text-to-speech", "chars")]
    return NS(client=TestClient(app), conn=conn, spend=lambda inr: log_usage(conn, service="text-to-speech", unit_type="chars", units=inr / per_char))


def test_there_is_money_until_the_days_limit_is_reached(day):
    day.spend(0.6)
    assert cost.within_budget(day.conn)
    day.spend(0.6)
    assert not cost.within_budget(day.conn)


def test_yesterdays_spending_does_not_count(day):
    day.spend(5)
    day.conn.execute("UPDATE usage_log SET ts = '2026-01-01T23:59:59+00:00'")
    assert cost.within_budget(day.conn)


@pytest.mark.parametrize("path, body", [
    ("/books/1/talk", {"text": "t"}),
    ("/books/1/ask", {"text": "t"}),
    ("/books/1/reply", {"text": "t", "turn_id": 1}),
    ("/hall/talk", {"text": "t", "lang": "en-IN", "at": "entrance"}),
    ("/notes", {"title": "Emma", "author": "Jane Austen", "genre": "fiction"}),
])
def test_what_costs_money_is_refused_when_the_day_is_spent(day, path, body):
    day.spend(2)
    refused = day.client.post(path, json=body)
    assert (refused.status_code, refused.json()["detail"]) == (402, "day_spent")


def test_no_book_is_taken_in_when_the_day_is_spent(day):
    day.spend(2)
    refused = day.client.post("/books/upload", files={"file": ("a.pdf", b"%PDF", "application/pdf")})
    assert (refused.status_code, refused.json()["detail"]) == (402, "day_spent")


def test_a_page_is_not_translated_when_the_day_is_spent(day):
    day.spend(2)
    refused = day.client.get("/books/1/narration/1?lang=hi-IN")
    assert (refused.status_code, refused.json()["detail"]) == (429, "allowance")


def test_new_sound_is_refused_but_what_was_made_before_still_plays(day, tmp_path):
    clip = day.client.get("/books/1/narration/1").json()["clips"][0]["audio_url"]
    day.spend(2)
    refused = day.client.get(clip)
    assert (refused.status_code, refused.json()["detail"]) == (429, "allowance")
    made = tmp_path / "made.wav"
    made.write_bytes(b"RIFF")
    day.conn.execute("UPDATE audio SET path = ? WHERE hash = ?", (str(made), clip.rsplit("/", 1)[1]))
    day.conn.commit()
    assert day.client.get(clip).content == b"RIFF"


def test_reading_goes_on_when_the_day_is_spent(day):
    day.spend(2)
    assert day.client.get("/books").status_code == 200


def test_no_call_begins_when_the_day_is_spent(day, monkeypatch):
    day.spend(2)
    monkeypatch.setattr(listen, "_admit", lambda hello: ["The Prince"])
    monkeypatch.setattr(listen, "_connect", lambda *a: pytest.fail("Sarvam was called"))
    app = FastAPI()
    app.include_router(listen.router)
    with TestClient(app).websocket_connect("/listen", headers=HERE) as ws:
        ws.send_json({"token": "t", "book_id": 1})
        assert ws.receive_json() == {"event": "spent"}
