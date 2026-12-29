"""One reply turn: score the reply to a turn-back, explain it, and remember it, in
the reader's own words, only when we are confident the idea was understood."""

import sqlite3

from ask_service import _log_chat_usage, _speak
from cost import log_usage
from memory_repo import remember
from score import generate_verdict, level_for, score_reply
from turns_repo import set_turn_reply


def handle_reply(
    conn: sqlite3.Connection, *, turn: sqlite3.Row, reply: str, lang: str, lazy: bool = False
) -> dict:
    probability, depth, tokens = score_reply(
        idea=turn["answer"], question=turn["turn_back"], reply=reply
    )
    log_usage(
        conn, service="sarvam-prism", unit_type="input_tokens",
        units=tokens, turn_id=turn["id"],
    )
    level = level_for(probability)
    set_turn_reply(conn, turn["id"], reply=reply, score=probability)

    memory_delta = None
    if level == "understood":
        memory_delta = remember(
            conn, user_id=turn["user_id"], book_id=turn["book_id"],
            fact=reply, confidence=probability, page_no=turn["page_no"], instead_of=turn["reply"],
        )

    verdict, usage = generate_verdict(
        idea=turn["answer"], question=turn["turn_back"], reply=reply, level=level, lang=lang
    )
    _log_chat_usage(conn, usage, turn["id"])

    return {
        "reply": reply,
        "score": probability,
        "depth": depth,
        "level": level,
        "verdict_text": verdict,
        "memory_delta": memory_delta,
        "due_at": None,  # P9
        **_speak(conn, turn["id"], verdict, lang, lazy),
    }
