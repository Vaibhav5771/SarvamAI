import ask_service
from answer import AnswerParseError, ChatUsage, GeneratedAnswer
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
    assert result["answer"] == ask_service.NOT_FOUND_ANSWERS["hi-IN"]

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
        lambda title, excerpts, question, **kwargs: GeneratedAnswer("The answer.", ["p1 text"], "And you?", False, ChatUsage(input_tokens=100, cached_input_tokens=20, output_tokens=15)),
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
        lambda title, excerpts, question, **kwargs: GeneratedAnswer("a", ["p1 text"], "q?", False, ChatUsage(100, 0, 10)),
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

    def flaky_then_ok(title, excerpts, question, **kwargs):
        attempts.append(1)
        if len(attempts) == 1:
            raise AnswerParseError("degenerate output", ChatUsage(50, 0, 5))
        return GeneratedAnswer("The answer.", ["p1 text"], "q?", False, ChatUsage(100, 0, 15))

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

    def always_fails(title, excerpts, question, **kwargs):
        raise AnswerParseError("degenerate output", ChatUsage(50, 0, 5))

    monkeypatch.setattr(ask_service, "generate_answer", always_fails)

    result = ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="q", at_page=1, selected_text=None,
    )

    assert result["grounding"] == "partial"
    assert result["citations"] == []
    assert result["answer"] == ask_service.PARSE_FAILURE_ANSWERS["hi-IN"]

    turn = conn.execute("SELECT grounding FROM turns WHERE id = ?", (result["turn_id"],)).fetchone()
    assert turn["grounding"] == "partial"


def _stub_answer(monkeypatch, quotes, reading=False, seen=None):
    def fake(title, excerpts, question, **kwargs):
        if seen is not None:
            seen.append(kwargs)
        return GeneratedAnswer("The answer.", quotes, "q?", reading, ChatUsage(100, 0, 15))

    monkeypatch.setattr(ask_service, "generate_answer", fake)


def test_a_reading_reply_is_partial_but_still_lights_its_quote(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)
    _stub_answer(monkeypatch, ["p1 text"], reading=True)

    result = ask_service.handle_ask(conn, user_id="u1", book_id=book_id, question="q", at_page=1, selected_text=None)

    assert result["grounding"] == "partial"
    assert result["reading"] is True
    assert result["citations"][0]["start"] == 0


def test_no_located_quote_is_partial_and_the_quote_stays_as_text(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)
    _stub_answer(monkeypatch, ["something paraphrased"])

    result = ask_service.handle_ask(conn, user_id="u1", book_id=book_id, question="q", at_page=1, selected_text=None)

    assert result["grounding"] == "partial"
    assert result["citations"] == [{"page_no": None, "text": "something paraphrased", "start": None, "end": None}]


def test_mode_is_stored_defaulted_and_citations_replay_from_history(tmp_path, monkeypatch):
    from turns_repo import list_turns

    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)
    seen = []
    _stub_answer(monkeypatch, ["p1 text", "p2 text"], seen=seen)

    ask_service.handle_ask(conn, user_id="u1", book_id=book_id, question="a", at_page=1, selected_text=None, mode="argue")
    ask_service.handle_ask(conn, user_id="u1", book_id=book_id, question="b", at_page=1, selected_text=None, mode="bogus")

    assert [k["mode"] for k in seen] == ["argue", "meant"]
    newest, older = list_turns(conn, user_id="u1", book_id=book_id)
    assert (older["mode"], newest["mode"]) == ("argue", "meant")
    assert [(c["page_no"], c["start"]) for c in older["citations"]] == [(1, 0), (2, 0)]


def test_tts_speaks_the_answer_only_never_a_quote(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)
    _stub_answer(monkeypatch, ["p1 text"])
    spoken = []
    monkeypatch.setattr(
        ask_service.speech, "synthesize",
        lambda conn, text, language_code: spoken.append(text) or {"billed_chars": 0, "audio_url": None, "engine": "device"},
    )

    ask_service.handle_ask(conn, user_id="u1", book_id=book_id, question="q", at_page=1, selected_text=None)

    assert "The answer." in spoken and "p1 text" not in spoken


def test_a_follow_up_is_searched_and_judged_with_the_last_exchange(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)
    seen = {}
    monkeypatch.setattr(ask_service, "embed_query", lambda text: (seen.update(search=text), ([0.1] * 768, 5))[1])
    monkeypatch.setattr(ask_service, "check_groundedness", lambda q, excerpts: (seen.update(gate=q), (0.9, 5))[1])
    monkeypatch.setattr(
        ask_service, "generate_answer",
        lambda *a, **kw: (seen.update(kw), GeneratedAnswer("a", ["p1 text"], "q?", False, ChatUsage(9, 0, 1)))[1],
    )

    ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="why is that?", at_page=1, selected_text=None,
        earlier=("what is virtue?", "It is reason."),
    )

    assert "what is virtue?" in seen["search"] and "why is that?" in seen["search"]
    assert "It is reason." in seen["gate"]
    assert seen["earlier"] == ("what is virtue?", "It is reason.")


def test_a_whole_book_question_skips_the_gate_and_answers_from_more_pages(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch, gate_prob=0.1)
    looked, seen = [], []
    monkeypatch.setattr(ask_service, "retrieve_top_k", lambda conn, book_id, vec, k=3: (looked.append(k), [1, 2])[1])
    monkeypatch.setattr(ask_service, "check_groundedness", lambda *a: (_ for _ in ()).throw(AssertionError("no gate")))
    _stub_answer(monkeypatch, ["p1 text"], seen=seen)

    result = ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="most famous quote?", at_page=1, selected_text=None, whole=True,
    )

    assert result["grounding"] == "from_book"
    assert looked == [ask_service.WHOLE_BOOK_PAGES] and seen[0]["whole"] is True


def test_a_whole_book_answer_that_quotes_nothing_real_is_refused(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)
    _stub_answer(monkeypatch, ["the ends justify the means"])

    result = ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="most famous quote?", at_page=1, selected_text=None, whole=True,
    )

    assert result["grounding"] == "not_found" and result["citations"] == []


def test_a_chosen_passage_is_always_judged_by_the_gate(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch, gate_prob=0.1)

    result = ask_service.handle_ask(
        conn, user_id="u1", book_id=book_id, question="summarise it", at_page=1, selected_text="p1", whole=True,
    )

    assert result["grounding"] == "not_found"


def test_a_question_while_listening_is_about_the_page_being_read_out(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch)
    seen = {}
    monkeypatch.setattr(ask_service, "check_groundedness", lambda q, excerpts: (seen.update(gate=q, judged=excerpts), (0.9, 5))[1])
    monkeypatch.setattr(
        ask_service, "generate_answer",
        lambda title, excerpts, question, **kw: (seen.update(pages=[e["page_no"] for e in excerpts], posed=question), GeneratedAnswer("A.", ["p3 text"], "", False, ChatUsage(1, 0, 1)))[1],
    )
    ask = dict(user_id="u1", book_id=book_id, question="what does he mean by that?", at_page=3, selected_text=None)

    result = ask_service.handle_ask(conn, **ask, listening=True)
    assert seen["pages"] == [3, 1] and seen["judged"][0] == "p3 text"  # as many pages as ever, this one first
    assert seen["gate"] == ask["question"] and "page 3" in seen["posed"]
    assert conn.execute("SELECT question FROM turns WHERE id = ?", (result["turn_id"],)).fetchone()[0] == ask["question"]

    ask_service.handle_ask(conn, **ask)
    assert seen["pages"] == [1, 2] and seen["posed"] == ask["question"]


def test_a_question_about_the_passage_passes_a_doubtful_gate_only_while_listening(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = _seed(conn)
    _patch_common(monkeypatch, gate_prob=0.3)
    judged = []
    monkeypatch.setattr(ask_service, "is_about_passage", lambda q, passage: (judged.append(passage), (q != "off topic", 5))[1])
    monkeypatch.setattr(ask_service, "generate_answer", lambda *a, **kw: GeneratedAnswer("A.", ["p3 text"], "", False, ChatUsage(1, 0, 1)))

    def ask(question, listening):
        return ask_service.handle_ask(
            conn, user_id="u1", book_id=book_id, question=question, at_page=3, selected_text=None, listening=listening
        )["grounding"]

    assert ask("what does that mean?", True) == "from_book"
    assert ask("off topic", True) == "not_found"
    assert judged == ["p3 text", "p3 text"]
    assert ask("what does that mean?", False) == "not_found" and len(judged) == 2

    # let past on the passage alone, it must quote the book or say it doesn't know
    monkeypatch.setattr(ask_service, "generate_answer", lambda *a, **kw: GeneratedAnswer("Made up.", ["not in the book"], "", False, ChatUsage(1, 0, 1)))
    assert ask("what does that mean?", True) == "not_found"
