"""kept_books table access: the library books a reader put on their shelf or
marked as a favourite. Always user-scoped.

Keyed by title and author, not books.id: the reading hall holds hundreds of
titles and only a few of them have their text in `books`."""

import sqlite3
from datetime import datetime, timezone


def keep_book(conn: sqlite3.Connection, *, user_id: str, title: str, author: str, on_shelf: bool, favourite: bool) -> dict:
    """Records both marks at once. A book with neither is forgotten."""
    if on_shelf or favourite:
        conn.execute(
            "INSERT INTO kept_books (user_id, title, author, on_shelf, favourite, updated_at) "
            "VALUES (?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(user_id, title, author) DO UPDATE SET "
            "on_shelf = excluded.on_shelf, favourite = excluded.favourite, updated_at = excluded.updated_at",
            (user_id, title, author, int(on_shelf), int(favourite), datetime.now(timezone.utc).isoformat()),
        )
    else:
        conn.execute("DELETE FROM kept_books WHERE user_id = ? AND title = ? AND author = ?", (user_id, title, author))
    conn.commit()
    return {"title": title, "author": author, "on_shelf": on_shelf, "favourite": favourite}


def list_kept(conn: sqlite3.Connection, *, user_id: str) -> list[dict]:
    rows = conn.execute(
        "SELECT title, author, on_shelf, favourite FROM kept_books WHERE user_id = ? ORDER BY updated_at DESC, title",
        (user_id,),
    ).fetchall()
    return [{**dict(r), "on_shelf": bool(r["on_shelf"]), "favourite": bool(r["favourite"])} for r in rows]
