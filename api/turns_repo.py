"""turns table access. Always user-scoped -- never return another user's rows."""

import json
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
    mode: str | None = None,
) -> int:
    ts = datetime.now(timezone.utc).isoformat()
    cur = conn.execute(
        "INSERT INTO turns (user_id, book_id, page_no, question, selected_text, mode, ts) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (user_id, book_id, page_no, question, selected_text, mode, ts),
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
    page_no: int | None = None,
    citations: list[dict] | None = None,
) -> None:
    """page_no, when given, moves the turn to the cited page."""
    conn.execute(
        "UPDATE turns SET answer = ?, grounding = ?, turn_back = ?, "
        "page_no = COALESCE(?, page_no), citations = ? WHERE id = ?",
        (answer, grounding, turn_back, page_no,
         json.dumps(citations) if citations is not None else None, turn_id),
    )
    conn.commit()


def get_turn(
    conn: sqlite3.Connection, turn_id: int | None, *, user_id: str, book_id: int
) -> sqlite3.Row | None:
    return conn.execute(
        "SELECT * FROM turns WHERE id = ? AND user_id = ? AND book_id = ?",
        (turn_id, user_id, book_id),
    ).fetchone()


def set_turn_reply(conn: sqlite3.Connection, turn_id: int, *, reply: str, score: float) -> None:
    conn.execute("UPDATE turns SET reply = ?, score = ? WHERE id = ?", (reply, score, turn_id))
    conn.commit()


HISTORY_FILTERS = {
    "from_book": "grounding = 'from_book'",
    "not_found": "grounding = 'not_found'",
    "replied": "reply IS NOT NULL",
}


def list_turns(
    conn: sqlite3.Connection, *, user_id: str, book_id: int,
    kind: str | None = None, q: str | None = None,
) -> list[dict]:
    """Newest first. `kind` is a HISTORY_FILTERS key, `q` a plain substring."""
    sql = (
        "SELECT id, ts, question, answer, grounding, page_no, score, mode, citations FROM turns "
        "WHERE user_id = ? AND book_id = ? AND answer IS NOT NULL"
    )
    args: list = [user_id, book_id]
    if kind in HISTORY_FILTERS:
        sql += f" AND {HISTORY_FILTERS[kind]}"  # fixed strings, never user text
    if q:
        sql += " AND instr(lower(question || ' ' || answer || ' ' || COALESCE(reply, '')), lower(?))"
        args.append(q)
    rows = conn.execute(sql + " ORDER BY id DESC LIMIT 100", args).fetchall()
    return [
        {
            "turn_id": row["id"],
            "ts": row["ts"],
            "question": row["question"],
            "answer": row["answer"],
            "grounding": row["grounding"],
            # A refusal cites nothing, whatever page it was asked from.
            "pages": [row["page_no"]] if row["page_no"] and row["grounding"] == "from_book" else [],
            "score": row["score"],
            "mode": row["mode"],
            # Stored at answer time: a replay is a render, never a re match.
            "citations": json.loads(row["citations"]) if row["citations"] else [],
        }
        for row in rows
    ]
