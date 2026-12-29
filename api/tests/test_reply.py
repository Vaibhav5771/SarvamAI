import pytest

import reply_service
from answer import ChatUsage
from books_repo import insert_book
from db import init_db
from memory_repo import list_memory
from turns_repo import create_turn, get_turn, set_turn_answer


def _turn(conn):
    conn.execute("INSERT INTO users (clerk_user_id, created_at) VALUES ('u1', '2026-01-01')")
    book_id = insert_book(conn, title="B", source="gutenberg", pages=["p1"])
    turn_id = create_turn(
        conn, user_id="u1", book_id=book_id, page_no=1, question="q", selected_text=None
    )
    set_turn_answer(conn, turn_id, answer="the idea", grounding="from_book", turn_back="and you?")
    return book_id, turn_id


@pytest.mark.parametrize("probability, remembered", [(0.9, 1), (0.5, 0), (0.1, 0)])
def test_only_confident_replies_are_remembered(tmp_path, monkeypatch, probability, remembered):
    conn = init_db(tmp_path / "app.db")
    book_id, turn_id = _turn(conn)
    monkeypatch.setattr(reply_service, "score_reply", lambda **kwargs: (probability, 2.0, 9))
    monkeypatch.setattr(reply_service, "generate_verdict", lambda **kwargs: ("ok", ChatUsage(9, 0, 2)))
    turn = get_turn(conn, turn_id, user_id="u1", book_id=book_id)

    for _ in range(2):  # replying again must not duplicate the memory
        reply_service.handle_reply(conn, turn=turn, reply="r", lang="en-IN")

    assert len(list_memory(conn, user_id="u1", book_id=book_id)) == remembered


def test_what_is_remembered_is_what_the_reader_said_last(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id, turn_id = _turn(conn)
    monkeypatch.setattr(reply_service, "score_reply", lambda **kwargs: (0.9, 2.0, 9))
    monkeypatch.setattr(reply_service, "generate_verdict", lambda **kwargs: ("ok", ChatUsage(9, 0, 2)))

    for said in ("I will wait before I answer.", "I will first look at my own mistakes."):
        turn = get_turn(conn, turn_id, user_id="u1", book_id=book_id)
        saved = reply_service.handle_reply(conn, turn=turn, reply=said, lang="en-IN")["memory_delta"]
        assert saved["fact"] == said

    assert [m["fact"] for m in list_memory(conn, user_id="u1", book_id=book_id)] == ["I will first look at my own mistakes."]


def test_another_user_cannot_read_the_turn(tmp_path):
    conn = init_db(tmp_path / "app.db")
    book_id, turn_id = _turn(conn)
    assert get_turn(conn, turn_id, user_id="u2", book_id=book_id) is None
