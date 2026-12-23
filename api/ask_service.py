"""One ask turn: retrieve -> gate (B1) -> chat, or refuse without ever
calling chat (no LLM call, no TTS call on a not_found)."""

import sqlite3

from answer import AnswerParseError, ChatUsage, find_citation_page, generate_answer
from books_repo import get_book, get_pages_by_numbers
from cost import log_usage
from embed import embed_query
from embed_service import ensure_book_embedded
from gate import check_groundedness, is_grounded
from retrieve import retrieve_top_k
from textutil import truncate_at_sentence
from turns_repo import create_turn, set_turn_answer

NOT_FOUND_ANSWER = "I can't find that in this book."
PARSE_FAILURE_ANSWER = "Something went wrong forming that answer — please try asking again."


def handle_ask(
    conn: sqlite3.Connection,
    *,
    user_id: str,
    book_id: int,
    question: str,
    at_page: int | None,
    selected_text: str | None,
) -> dict:
    book = get_book(conn, book_id)
    turn_id = create_turn(
        conn,
        user_id=user_id,
        book_id=book_id,
        page_no=at_page,
        question=question,
        selected_text=selected_text,
    )

    embed_tokens = ensure_book_embedded(conn, book_id, book["title"])
    if embed_tokens:
        log_usage(
            conn, service="embeddinggemma-2", unit_type="input_tokens",
            units=embed_tokens, turn_id=turn_id,
        )

    # selected_text biases retrieval when present (B2, backend half).
    query_text = f"{selected_text}\n\n{question}" if selected_text else question
    query_vector, query_tokens = embed_query(query_text)
    log_usage(
        conn, service="embeddinggemma-2", unit_type="input_tokens",
        units=query_tokens, turn_id=turn_id,
    )

    top_pages = retrieve_top_k(conn, book_id, query_vector, k=3)
    excerpts = get_pages_by_numbers(conn, book_id, top_pages)

    if not excerpts:
        return _not_found(conn, turn_id)

    gate_prob, gate_tokens = check_groundedness(question, [e["text"] for e in excerpts])
    log_usage(
        conn, service="sarvam-prism", unit_type="input_tokens",
        units=gate_tokens, turn_id=turn_id,
    )

    if not is_grounded(gate_prob):
        return _not_found(conn, turn_id)

    # The chat skill's own docs flag this as "real and a little flaky" —
    # verified live twice in one session (a whitespace runaway, and a
    # nested-quote response neither json.loads nor the regex fallback could
    # recover). One retry, each attempt's cost logged even if it fails, so
    # a flaky reply degrades instead of 500ing the whole request.
    try:
        answer_text, cited_sentence, chat_usage = generate_answer(
            book["title"], excerpts, question
        )
    except AnswerParseError as first_error:
        _log_chat_usage(conn, first_error.usage, turn_id)
        try:
            answer_text, cited_sentence, chat_usage = generate_answer(
                book["title"], excerpts, question
            )
        except AnswerParseError as second_error:
            _log_chat_usage(conn, second_error.usage, turn_id)
            set_turn_answer(conn, turn_id, answer=PARSE_FAILURE_ANSWER, grounding="partial")
            return {
                "turn_id": turn_id,
                "grounding": "partial",
                "answer": PARSE_FAILURE_ANSWER,
                "citations": [],
                "turn_back": None,
                "audio_url": None,
            }

    answer_text = truncate_at_sentence(answer_text, 250)
    _log_chat_usage(conn, chat_usage, turn_id)

    citation = find_citation_page(excerpts, cited_sentence)
    set_turn_answer(conn, turn_id, answer=answer_text, grounding="from_book")

    return {
        "turn_id": turn_id,
        "grounding": "from_book",
        "answer": answer_text,
        "citations": [citation],
        "turn_back": None,  # P7
        "audio_url": None,  # P6
    }


def _log_chat_usage(conn: sqlite3.Connection, chat_usage: ChatUsage, turn_id: int) -> None:
    if chat_usage.cached_input_tokens:
        log_usage(
            conn, service="sarvam-105b-conversations", unit_type="cached_input_tokens",
            units=chat_usage.cached_input_tokens, turn_id=turn_id,
        )
    uncached = chat_usage.input_tokens - chat_usage.cached_input_tokens
    if uncached:
        log_usage(
            conn, service="sarvam-105b-conversations", unit_type="input_tokens",
            units=uncached, turn_id=turn_id,
        )
    log_usage(
        conn, service="sarvam-105b-conversations", unit_type="output_tokens",
        units=chat_usage.output_tokens, turn_id=turn_id,
    )


def _not_found(conn: sqlite3.Connection, turn_id: int) -> dict:
    set_turn_answer(conn, turn_id, answer=NOT_FOUND_ANSWER, grounding="not_found")
    return {
        "turn_id": turn_id,
        "grounding": "not_found",
        "answer": NOT_FOUND_ANSWER,
        "citations": [],
        "turn_back": None,
        "audio_url": None,
    }
