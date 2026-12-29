"""One ask turn: retrieve -> gate (B1) -> chat, or refuse without ever
calling chat (no LLM call, no TTS call on a not_found). A question about the
whole book has no gate: it is refused after chat, when it quotes nothing real. Every turn also
speaks its answer (bulbul TTS, cached, device fallback) -- P6."""

import sqlite3

import speech
from answer import (
    AnswerParseError,
    ChatUsage,
    generate_answer,
    normalize_mode,
    resolve_citations,
)
from books_repo import get_book, get_pages_by_numbers
from cost import log_usage
from embed import embed_query
from embed_service import ensure_book_embedded
from languages import words
from gate import check_groundedness, is_about_passage, is_grounded
from retrieve import retrieve_top_k
from textutil import truncate_at_sentence
from turns_repo import create_turn, set_turn_answer

WHOLE_BOOK_PAGES = 6  # a question about the whole book is answered from more of it

NOT_FOUND_ANSWER = "I can't find that in this book."
PARSE_FAILURE_ANSWER = "Something went wrong forming that answer — please try asking again."

NOT_FOUND_ANSWERS = {
    "en-IN": NOT_FOUND_ANSWER,
    "hi-IN": "यह बात मुझे इस किताब में नहीं मिली।",
    "mr-IN": "हे मला या पुस्तकात सापडले नाही.",
    **words("not_found"),
}
PARSE_FAILURE_ANSWERS = {
    "en-IN": PARSE_FAILURE_ANSWER,
    "hi-IN": "जवाब बनाने में गड़बड़ हुई। कृपया फिर से पूछिए।",
    "mr-IN": "उत्तर तयार करताना अडचण आली. कृपया पुन्हा विचारा.",
    **words("parse_failure"),
}


def handle_ask(
    conn: sqlite3.Connection,
    *,
    user_id: str,
    book_id: int,
    question: str,
    at_page: int | None,
    selected_text: str | None,
    lang: str = "hi-IN",
    mode: str | None = None,
    earlier: tuple[str, str] | None = None,
    lazy: bool = False,
    whole: bool = False,
    listening: bool = False,
) -> dict:
    """`earlier` is the last question and answer, when this one leans on it.
    `lazy` hands back the address of the sound before the sound is made.
    `whole` is a question about the book rather than one topic in it.
    `listening` is asked in the middle of page `at_page` being read out, so "what
    does he mean by that?" is about that page."""
    mode = normalize_mode(mode)
    whole = whole and not selected_text  # a chosen passage is a topic
    book = get_book(conn, book_id)
    author = book["author"]  # none for the first four: personas.py knows more of them
    turn_id = create_turn(
        conn,
        user_id=user_id,
        book_id=book_id,
        page_no=at_page,
        question=question,
        selected_text=selected_text,
        mode=mode,
    )

    embed_tokens = ensure_book_embedded(conn, book_id, book["title"])
    if embed_tokens:
        log_usage(
            conn, service="embeddinggemma-2", unit_type="input_tokens",
            units=embed_tokens, turn_id=turn_id,
        )

    # selected_text biases retrieval when present (B2, backend half).
    # A question that leans on the last one means nothing to a search on its own.
    query_text = "\n\n".join(t for t in (selected_text, earlier and earlier[0], question) if t)
    query_vector, query_tokens = embed_query(query_text)
    log_usage(
        conn, service="embeddinggemma-2", unit_type="input_tokens",
        units=query_tokens, turn_id=turn_id,
    )

    top_pages = retrieve_top_k(conn, book_id, query_vector, k=WHOLE_BOOK_PAGES if whole else 3)
    if listening and at_page:
        top_pages = [at_page, *(p for p in top_pages if p != at_page)][: len(top_pages)]
    excerpts = get_pages_by_numbers(conn, book_id, top_pages)
    if selected_text and at_page:
        # The page the reader is on is searched first for a quote.
        excerpts.sort(key=lambda e: e["page_no"] != at_page)

    if not excerpts:
        return _not_found(conn, turn_id, lang, lazy)

    # No few pages can show which quote is the best one, or sum up a book, so the
    # gate would refuse every such question. The quotes are checked below instead.
    posed = f"(Asked while listening to page {at_page}: words like 'this' and 'that' mean what it says.) {question}" if listening else question
    must_quote = whole  # let past the gate, so only a real quote shows it is from the book
    if not whole:
        asked = f"Earlier: {earlier[0]} {earlier[1]}\nNow: {question}" if earlier else question
        gate_prob, gate_tokens = check_groundedness(asked, [e["text"] for e in excerpts])
        log_usage(
            conn, service="sarvam-prism", unit_type="input_tokens",
            units=gate_tokens, turn_id=turn_id,
        )
        allowed = is_grounded(gate_prob)
        if not allowed and listening and at_page:
            allowed, passage_tokens = is_about_passage(question, excerpts[0]["text"])
            must_quote = True
            log_usage(
                conn, service="sarvam-prism", unit_type="input_tokens",
                units=passage_tokens, turn_id=turn_id,
            )
        if not allowed:
            return _not_found(conn, turn_id, lang, lazy)

    # The chat skill's own docs flag this as "real and a little flaky" —
    # verified live twice in one session (a whitespace runaway, and a
    # nested-quote response neither json.loads nor the regex fallback could
    # recover). One retry, each attempt's cost logged even if it fails, so
    # a flaky reply degrades instead of 500ing the whole request.
    try:
        generated = generate_answer(book["title"], excerpts, posed, lang=lang, mode=mode, earlier=earlier, whole=whole, author=author)
    except AnswerParseError as first_error:
        _log_chat_usage(conn, first_error.usage, turn_id)
        try:
            generated = generate_answer(book["title"], excerpts, posed, lang=lang, mode=mode, earlier=earlier, whole=whole, author=author)
        except AnswerParseError as second_error:
            _log_chat_usage(conn, second_error.usage, turn_id)
            failure = PARSE_FAILURE_ANSWERS.get(lang, PARSE_FAILURE_ANSWER)
            set_turn_answer(conn, turn_id, answer=failure, grounding="partial")
            return {
                "turn_id": turn_id,
                "grounding": "partial",
                "reading": False,
                "answer": failure,
                "citations": [],
                "turn_back": None,
                **_speak(conn, turn_id, failure, lang, lazy),
            }

    answer_text = truncate_at_sentence(generated.answer, 250)
    _log_chat_usage(conn, generated.usage, turn_id)

    citations = resolve_citations(excerpts, generated.quotes)
    located = [c for c in citations if c["start"] is not None]
    if must_quote and not located:
        return _not_found(conn, turn_id, lang, lazy)
    # A reply with no located quote, or one that interprets beyond the page,
    # is honest about it: partial, never from_book.
    grounding = "from_book" if located and not generated.reading else "partial"
    turn_back = truncate_at_sentence(generated.turn_back.strip(), 150) or None
    set_turn_answer(
        conn, turn_id, answer=answer_text, grounding=grounding,
        turn_back=turn_back, page_no=located[0]["page_no"] if located else None,
        citations=citations,
    )

    return {
        "turn_id": turn_id,
        "grounding": grounding,
        "reading": generated.reading,
        "answer": answer_text,
        "citations": citations,
        "turn_back": turn_back,
        # Its own clip, so P9 can replay the question alone from the cache.
        "turn_back_audio_url": (
            _speak(conn, turn_id, turn_back, lang, lazy)["audio_url"] if turn_back else None
        ),
        **_speak(conn, turn_id, answer_text, lang, lazy),
    }


def _speak(conn: sqlite3.Connection, turn_id: int | None, text: str, lang: str, lazy: bool = False) -> dict:
    """TTS the answer, cached by hash(text, speaker, lang) -- a repeat turn
    (or the spaced re-ask in P9) never pays for synthesis twice."""
    make = speech.register if lazy else speech.synthesize
    result = make(conn, text=text, language_code=lang)
    if result["billed_chars"]:
        log_usage(
            conn, service="text-to-speech", unit_type="chars",
            units=result["billed_chars"], turn_id=turn_id,
        )
    return {
        "audio_url": result["audio_url"],
        "tts_engine": result["engine"],
        "language_code": lang,
    }


def _log_chat_usage(conn: sqlite3.Connection, chat_usage: ChatUsage, turn_id: int | None = None) -> None:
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


def _not_found(conn: sqlite3.Connection, turn_id: int, lang: str, lazy: bool = False) -> dict:
    refusal = NOT_FOUND_ANSWERS.get(lang, NOT_FOUND_ANSWER)
    set_turn_answer(conn, turn_id, answer=refusal, grounding="not_found")
    return {
        "turn_id": turn_id,
        "grounding": "not_found",
        "reading": False,
        "answer": refusal,
        "citations": [],
        "turn_back": None,
        # Always a cache hit in production: main.py's startup pre-synthesizes
        # this exact clip per language, so the gate path never calls Sarvam
        # TTS live (B1's "no TTS call" guarantee holds for TTS too).
        **_speak(conn, turn_id, refusal, lang, lazy),
    }
