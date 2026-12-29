"""memory table access. Always user-scoped."""

import sqlite3
from datetime import datetime, timezone


def remember(
    conn: sqlite3.Connection,
    *,
    user_id: str,
    book_id: int,
    fact: str,
    confidence: float,
    page_no: int | None,
    instead_of: str | None = None,
) -> dict:
    """`instead_of` is what they said before to the same question: it is replaced, not kept beside this."""
    now = datetime.now(timezone.utc).isoformat()
    row = conn.execute(
        "SELECT id FROM memory WHERE user_id = ? AND book_id = ? AND fact IN (?, ?) ORDER BY id DESC",
        (user_id, book_id, fact, instead_of),
    ).fetchone()
    if row:
        conn.execute(
            "UPDATE memory SET fact = ?, confidence = ?, page_no = ?, last_asked_at = ? WHERE id = ?",
            (fact, confidence, page_no, now, row["id"]),
        )
    else:
        conn.execute(
            "INSERT INTO memory (user_id, book_id, fact, confidence, page_no, last_asked_at) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (user_id, book_id, fact, confidence, page_no, now),
        )
    conn.commit()
    return {"fact": fact, "confidence": confidence, "page": page_no}


def list_memory(conn: sqlite3.Connection, *, user_id: str, book_id: int) -> list[dict]:
    rows = conn.execute(
        "SELECT id, fact, confidence, page_no AS page FROM memory "
        "WHERE user_id = ? AND book_id = ? ORDER BY id DESC",
        (user_id, book_id),
    ).fetchall()
    return [dict(row) for row in rows]


def correct_memory(
    conn: sqlite3.Connection, memory_id: int, *, user_id: str, book_id: int, fact: str
) -> bool:
    cur = conn.execute(
        "UPDATE memory SET fact = ? WHERE id = ? AND user_id = ? AND book_id = ?",
        (fact, memory_id, user_id, book_id),
    )
    conn.commit()
    return cur.rowcount == 1


def forget_memory(conn: sqlite3.Connection, memory_id: int, *, user_id: str, book_id: int) -> bool:
    cur = conn.execute(
        "DELETE FROM memory WHERE id = ? AND user_id = ? AND book_id = ?",
        (memory_id, user_id, book_id),
    )
    conn.commit()
    return cur.rowcount == 1
