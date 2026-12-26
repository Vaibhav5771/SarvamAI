import httpx
import pytest
from fastapi import HTTPException
from openai import RateLimitError
from sarvamai.core.api_error import ApiError

import talk_service
from books_repo import insert_book
from db import init_db
from intent import Intent
from routes.talk import talk
from turns_repo import create_turn, get_turn, set_turn_answer, set_turn_reply


@pytest.fixture
def call(tmp_path, monkeypatch):
    """A call with one turn behind it, and stand-ins that say who was asked."""
    conn = init_db(tmp_path / "app.db")
    conn.execute("INSERT INTO users (clerk_user_id, created_at) VALUES ('u1', '2026-01-01')")
    book_id = insert_book(conn, title="B", source="gutenberg", pages=["p1"])
    turn_id = create_turn(conn, user_id="u1", book_id=book_id, page_no=1, question="q1", selected_text=None)
    set_turn_answer(conn, turn_id, answer="a1", grounding="from_book", turn_back="and you?")
    asked = []
    monkeypatch.setattr(talk_service, "handle_ask", lambda conn, **kw: (asked.append(("ask", kw)), {"turn_id": 9})[1])
    monkeypatch.setattr(talk_service, "handle_reply", lambda conn, **kw: (asked.append(("reply", kw)), {"level": "understood"})[1])
    return conn, book_id, turn_id, asked


def _say(monkeypatch, call, kind, leans=False, with_turn=True, whole=False):
    conn, book_id, turn_id, _ = call
    seen = {}
    monkeypatch.setattr(talk_service, "read_intent", lambda text, **kw: (seen.update(kw), Intent(kind, leans, 5, whole))[1])
    turn = get_turn(conn, turn_id, user_id="u1", book_id=book_id) if with_turn else None
    result = talk_service.handle_talk(conn, user_id="u1", book_id=book_id, text="t", lang="hi-IN", turn=turn)
    return result, seen


def test_a_question_is_asked_and_leans_on_the_last_one_only_when_it_does(monkeypatch, call):
    _say(monkeypatch, call, "question", leans=False)
    _say(monkeypatch, call, "question", leans=True)
    assert [kw["earlier"] for _, kw in call[3]] == [None, ("q1", "a1")]


def test_a_reply_goes_to_the_question_that_was_waiting(monkeypatch, call):
    result, seen = _say(monkeypatch, call, "reply")
    assert result["kind"] == "reply" and call[3][0][0] == "reply"
    assert seen == {"book": "B", "answered": "a1", "asked": "and you?"}


def test_a_question_already_replied_to_is_not_waiting(monkeypatch, call):
    conn, _, turn_id, _ = call
    set_turn_reply(conn, turn_id, reply="r", score=0.9)
    _, seen = _say(monkeypatch, call, "question")
    assert seen["asked"] is None


@pytest.mark.parametrize("kind", ["greeting", "goodbye", "unclear", "repeat", "other"])
def test_small_talk_never_reaches_the_book(monkeypatch, call, kind):
    result, _ = _say(monkeypatch, call, kind)
    assert result["kind"] == kind and call[3] == []
    assert bool(result.get("line")) == (kind in ("greeting", "goodbye", "unclear"))


def test_another_readers_turn_is_refused(call):
    conn, book_id, turn_id, _ = call
    with pytest.raises(HTTPException) as refused:
        talk(book_id, {"text": "t", "turn_id": turn_id}, user_id="u2", db=conn)
    assert refused.value.status_code == 404


@pytest.mark.parametrize("text", ["", "   ", "x" * 2001, None])
def test_nothing_or_too_much_is_refused(call, text):
    conn, book_id, *_ = call
    with pytest.raises(HTTPException) as refused:
        talk(book_id, {"text": text}, user_id="u1", db=conn)
    assert refused.value.status_code == 400


def test_an_objection_is_argued_with(monkeypatch, call):
    result, _ = _say(monkeypatch, call, "objection")
    assert result["kind"] == "question" and call[3][0][1]["mode"] == "argue"


@pytest.mark.parametrize("error, status", [
    (ApiError(status_code=402), 402),
    (ApiError(status_code=500), 502),
    (RateLimitError("slow down", response=httpx.Response(429, request=httpx.Request("POST", "http://x")), body=None), 429),
])
def test_what_went_wrong_at_sarvam_is_passed_on(monkeypatch, call, error, status):
    def broken(*args, **kwargs):
        raise error

    monkeypatch.setattr(talk_service, "read_intent", broken)
    with pytest.raises(HTTPException) as failed:
        talk(call[1], {"text": "t"}, user_id="u1", db=call[0])
    assert failed.value.status_code == status


def test_a_question_about_the_whole_book_is_passed_on_as_one(monkeypatch, call):
    _say(monkeypatch, call, "question", whole=True)
    _say(monkeypatch, call, "question")
    assert [kw["whole"] for _, kw in call[3]] == [True, False]
