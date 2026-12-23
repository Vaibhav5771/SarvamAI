"""reading_progress table access: the reader's real bookmark. Always user-scoped."""

import sqlite3
from datetime import datetime, timezone


def save_progress(conn: sqlite3.Connection, *, user_id: str, book_id: int, page: int) -> dict:
    """Records the page the reader is on. max_page only ever grows (it drives
    the 'how far in' percentage); last_page follows the reader backwards too."""
    now = datetime.now(timezone.utc).isoformat()
    conn.execute(
        "INSERT INTO reading_progress (user_id, book_id, last_page, max_page, updated_at) "
        "VALUES (?, ?, ?, ?, ?) "
        "ON CONFLICT(user_id, book_id) DO UPDATE SET "
        "last_page = excluded.last_page, "
        "max_page = MAX(max_page, excluded.max_page), "
        "updated_at = excluded.updated_at",
        (user_id, book_id, page, page, now),
    )
    conn.commit()
    return get_progress(conn, user_id=user_id, book_id=book_id)  # type: ignore[return-value]


def get_progress(conn: sqlite3.Connection, *, user_id: str, book_id: int) -> dict | None:
    row = conn.execute(
        "SELECT last_page, max_page, updated_at FROM reading_progress WHERE user_id = ? AND book_id = ?",
        (user_id, book_id),
    ).fetchone()
    return dict(row) if row else None


def list_progress(conn: sqlite3.Connection, *, user_id: str) -> dict[int, dict]:
    rows = conn.execute(
        "SELECT book_id, last_page, max_page, updated_at FROM reading_progress WHERE user_id = ?",
        (user_id,),
    ).fetchall()
    return {r["book_id"]: {k: r[k] for k in ("last_page", "max_page", "updated_at")} for r in rows}
