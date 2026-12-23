import ask_service
from answer import AnswerParseError, ChatUsage
from books_repo import insert_book
from db import init_db


def _seed(conn):
    conn.execute("INSERT INTO users (clerk_user_id, created_at) VALUES ('u1', '2026-01-01')")
    book_id = insert_book(conn, title="Meditations", source="gutenberg", pages=["p1 text", "p2 text", "p3 text"])
    conn.commit()
    return book_id


def _patch_common(monkeypatch, *, embed_tokens=0, gate_prob=0.9):
    monkeypatch.setattr(ask_service, "ensure_book_embedded", lambda conn, book_id, title: embed_tokens)
    monkeypatch.setattr(ask_service, "embed_query", lambda text: ([0.1] * 768, 7))
    monkeypatch.setattr(ask_service, "retrieve_top_k", lambda conn, book_id, vec, k=3: [1, 2])
    monkeypatch.setattr(ask_service, "check_groundedness", lambda question, excerpts: (gate_prob, 11))


def test_not_found_never_calls_chat(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch, gate_prob=0.1)

    def fail_if_called(*a, **k):
        raise AssertionError("generate_answer must not be called on a not_found")

    monkeypatch.setattr(ask_service, "generate_answer", fail_if_called)

    result = ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="who won the 2026 world cup?",
        at_page=1, selected_text=None,
    )

    assert result["grounding"] == "not_found"
    assert result["citations"] == []
    assert result["answer"] == ask_service.NOT_FOUND_ANSWER

    services_logged = {r["service"] for r in conn.execute("SELECT service FROM usage_log")}
    assert "sarvam-105b-conversations" not in services_logged
    assert "embeddinggemma-2" in services_logged
    assert "sarvam-prism" in services_logged

    turn = conn.execute("SELECT grounding, answer FROM turns WHERE id = ?", (result["turn_id"],)).fetchone()
    assert turn["grounding"] == "not_found"


def test_from_book_returns_answer_and_citation(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch, gate_prob=0.9)

    monkeypatch.setattr(
        ask_service, "generate_answer",
        lambda title, excerpts, question: ("The answer.", "p1 text", ChatUsage(input_tokens=100, cached_input_tokens=20, output_tokens=15)),
    )

    result = ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="what is in p1?",
        at_page=1, selected_text=None,
    )

    assert result["grounding"] == "from_book"
    assert result["answer"] == "The answer."
    assert result["citations"][0]["page_no"] == 1
    assert result["citations"][0]["text"] == "p1 text"

    cached_rows = [r for r in conn.execute("SELECT * FROM usage_log WHERE service='sarvam-105b-conversations' AND unit_type='cached_input_tokens'")]
    assert cached_rows[0]["units"] == 20
    uncached_rows = [r for r in conn.execute("SELECT * FROM usage_log WHERE service='sarvam-105b-conversations' AND unit_type='input_tokens'")]
    assert uncached_rows[0]["units"] == 80
    output_rows = [r for r in conn.execute("SELECT * FROM usage_log WHERE service='sarvam-105b-conversations' AND unit_type='output_tokens'")]
    assert output_rows[0]["units"] == 15


def test_selected_text_biases_the_retrieval_query(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)
    monkeypatch.setattr(
        ask_service, "generate_answer",
        lambda title, excerpts, question: ("a", "p1 text", ChatUsage(100, 0, 10)),
    )

    captured = {}

    def fake_embed_query(text):
        captured["text"] = text
        return [0.1] * 768, 5

    monkeypatch.setattr(ask_service, "embed_query", fake_embed_query)

    ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="what does this mean?",
        at_page=1, selected_text="a specific passage",
    )

    assert "a specific passage" in captured["text"]
    assert "what does this mean?" in captured["text"]


def test_no_excerpts_is_not_found_without_gate_call(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    monkeypatch.setattr(ask_service, "ensure_book_embedded", lambda *a: 0)
    monkeypatch.setattr(ask_service, "embed_query", lambda text: ([0.1] * 768, 5))
    monkeypatch.setattr(ask_service, "retrieve_top_k", lambda *a, **k: [])

    def fail_if_called(*a, **k):
        raise AssertionError("gate must not run with no excerpts")

    monkeypatch.setattr(ask_service, "check_groundedness", fail_if_called)

    result = ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="q", at_page=1, selected_text=None,
    )
    assert result["grounding"] == "not_found"


def test_retries_once_on_parse_failure_then_succeeds(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)

    attempts = []

    def flaky_then_ok(title, excerpts, question):
        attempts.append(1)
        if len(attempts) == 1:
            raise AnswerParseError("degenerate output", ChatUsage(50, 0, 5))
        return "The answer.", "p1 text", ChatUsage(100, 0, 15)

    monkeypatch.setattr(ask_service, "generate_answer", flaky_then_ok)

    result = ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="q", at_page=1, selected_text=None,
    )

    assert len(attempts) == 2
    assert result["grounding"] == "from_book"
    assert result["answer"] == "The answer."

    # Both attempts' output tokens are logged -- a failed call still billed.
    output_rows = conn.execute(
        "SELECT units FROM usage_log WHERE service='sarvam-105b-conversations' AND unit_type='output_tokens' ORDER BY id"
    ).fetchall()
    assert [r["units"] for r in output_rows] == [5, 15]


def test_degrades_to_partial_after_two_failed_attempts(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)

    def always_fails(title, excerpts, question):
        raise AnswerParseError("degenerate output", ChatUsage(50, 0, 5))

    monkeypatch.setattr(ask_service, "generate_answer", always_fails)

    result = ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="q", at_page=1, selected_text=None,
    )

    assert result["grounding"] == "partial"
    assert result["citations"] == []
    assert result["answer"] == ask_service.PARSE_FAILURE_ANSWER

    turn = conn.execute("SELECT grounding FROM turns WHERE id = ?", (result["turn_id"],)).fetchone()
    assert turn["grounding"] == "partial"
