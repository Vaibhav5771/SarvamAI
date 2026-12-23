"""turns table access. Always user-scoped -- never return another user's rows."""

import sqlite3
from datetime import datetime, timezone


def create_turn(
    conn: sqlite3.Connection,
    *,
    user_id: str,
    book_id: int,
    page_no: int | None,
    question: str,
    selected_text: str | None,
) -> int:
    ts = datetime.now(timezone.utc).isoformat()
    cur = conn.execute(
        "INSERT INTO turns (user_id, book_id, page_no, question, selected_text, ts) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (user_id, book_id, page_no, question, selected_text, ts),
    )
    conn.commit()
    return cur.lastrowid


def set_turn_answer(
    conn: sqlite3.Connection,
    turn_id: int,
    *,
    answer: str,
    grounding: str,
    turn_back: str | None = None,
) -> None:
    conn.execute(
        "UPDATE turns SET answer = ?, grounding = ?, turn_back = ? WHERE id = ?",
        (answer, grounding, turn_back, turn_id),
    )
    conn.commit()
