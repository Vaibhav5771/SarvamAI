import json
from types import SimpleNamespace as NS

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import book_note
from answer import AnswerParseError
from auth import get_current_user_id
from db import TABLES, get_connection, init_db
from deps import get_db
from routes import notes

BOOK = {"title": "Moby-Dick", "author": "Melville", "genre": "Fiction"}
GOOD = {"known": True, "summary": "A sailor joins a whaling voyage.", "published": "1851"}


@pytest.fixture
def reply(monkeypatch):
    """Sets what the model says next (or raises); returns the calls made to it."""
    state = NS(content=None, calls=[])

    def completions(**kwargs):
        state.calls.append(kwargs)
        if isinstance(state.content, Exception):
            raise state.content
        content = state.content if state.content is None or isinstance(state.content, str) else json.dumps(state.content)
        usage = NS(prompt_tokens=300, completion_tokens=90, prompt_tokens_details=NS(cached_tokens=100))
        return NS(choices=[NS(message=NS(content=content), finish_reason="stop")], usage=usage)

    monkeypatch.setattr(book_note, "_get_client", lambda: NS(chat=NS(completions=completions)))
    return state


@pytest.fixture
def client(tmp_path):
    init_db(tmp_path / "app.db").close()
    app = FastAPI()
    app.include_router(notes.router)

    def db():
        c = get_connection(tmp_path / "app.db")
        try:
            yield c
        finally:
            c.close()

    app.dependency_overrides[get_db] = db
    app.dependency_overrides[get_current_user_id] = lambda: "u1"
    return TestClient(app)


def _rows(tmp_path, table):
    conn = get_connection(tmp_path / "app.db")
    try:
        return [tuple(r) for r in conn.execute(f"SELECT * FROM {table}")]
    finally:
        conn.close()


def test_a_known_book_has_a_summary_and_a_date(reply):
    reply.content = {**GOOD, "summary": "A sailor joins\n\n a whaling voyage. "}
    note = book_note.generate_book_note("Moby-Dick", "Melville", "Fiction")
    assert (note.summary, note.published) == ("A sailor joins a whaling voyage.", "1851")
    call = reply.calls[0]
    assert "Moby-Dick" not in call["messages"][0]["content"]  # the stable part stays cacheable
    assert "Moby-Dick" in call["messages"][1]["content"]
    assert call["reasoning_effort"] is None
    assert call["request_options"] == {"timeout_in_seconds": 12, "max_retries": 0}


@pytest.mark.parametrize("said", [
    {"known": False}, {"summary": "  "}, {"known": "yes"}, {"summary": None},
    {"published": ""}, {"published": "unknown"}, {"published": None},  # what it can't date, it made up
])
def test_an_unknown_book_gets_nothing_at_all(reply, said):
    reply.content = {**GOOD, **said}
    assert book_note.generate_book_note("X", "Y", "Fiction")[:2] == (None, None)


@pytest.mark.parametrize("date, kept", [
    ("c. 180 CE", "c. 180 CE"), ("c. 5th century BCE", "c. 5th century BCE"),
    ("162", "c. 162"), ("1901-1892", None), ("1851, or some years after", None),
])
def test_a_doubtful_date_is_left_off(reply, date, kept):
    reply.content = {**GOOD, "published": date}
    note = book_note.generate_book_note("X", "Y", "Fiction")
    assert (note.summary, note.published) == (GOOD["summary"], kept)


@pytest.mark.parametrize("content", [None, "", "not json"])
def test_an_unreadable_reply_still_carries_its_cost(reply, content):
    reply.content = content
    with pytest.raises(AnswerParseError) as caught:
        book_note.generate_book_note("X", "Y", "Fiction")
    assert caught.value.usage.output_tokens == 90


def test_the_route_answers_logs_the_cost_and_stores_no_words(reply, client, tmp_path):
    reply.content = GOOD
    assert client.post("/notes", json=BOOK).json() == {"summary": GOOD["summary"], "published": "1851"}
    assert sorted(r[2] for r in _rows(tmp_path, "usage_log")) == [90.0, 100.0, 200.0]
    for table in TABLES:
        assert GOOD["summary"] not in str(_rows(tmp_path, table))
    client.post("/notes", json=BOOK)
    assert len(reply.calls) == 2  # asked afresh each time


@pytest.mark.parametrize("bad", [{"title": ""}, {"author": None}, {"genre": " "}, {"title": "x" * 201}, {"genre": "x" * 41}])
def test_the_route_refuses_bad_input_without_asking(reply, client, bad):
    assert client.post("/notes", json={**BOOK, **bad}).status_code == 400
    assert reply.calls == []


@pytest.mark.parametrize("content, logged", [(TimeoutError(), 0), ("not json", 3)])
def test_a_failure_is_a_502_and_logged_if_billed(reply, client, tmp_path, content, logged):
    reply.content = content
    assert client.post("/notes", json=BOOK).status_code == 502
    assert len(_rows(tmp_path, "usage_log")) == logged


def test_notes_need_a_session():
    app = FastAPI()
    app.include_router(notes.router)
    assert TestClient(app).post("/notes", json=BOOK).status_code == 401
