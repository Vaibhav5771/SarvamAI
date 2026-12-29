"""Embeds a book's chunks once -- never re-embeds a book that already has
vectors, so an ask on an already-embedded book costs nothing extra here."""

import sqlite3
import threading
from collections import defaultdict

from embed import embed_pages
from vectors_repo import has_vectors, store_vector

_one_at_a_time: defaultdict[int, threading.Lock] = defaultdict(threading.Lock)  # by book; the server is one process


def ensure_book_embedded(conn: sqlite3.Connection, book_id: int, book_title: str) -> int:
    """Returns input tokens spent embedding (0 if already embedded or no pages)."""
    if has_vectors(conn, book_id):
        return 0
    # Two first questions may come here together: only one is to pay.
    with _one_at_a_time[book_id]:
        return 0 if has_vectors(conn, book_id) else _embed(conn, book_id, book_title)


def _embed(conn: sqlite3.Connection, book_id: int, book_title: str) -> int:
    rows = conn.execute(
        "SELECT page_no, text FROM chunks WHERE book_id = ? ORDER BY page_no", (book_id,)
    ).fetchall()
    if not rows:
        return 0

    vectors, tokens = embed_pages(book_title, [row["text"] for row in rows])
    for row, vector in zip(rows, vectors):
        store_vector(conn, book_id, row["page_no"], vector)
    conn.commit()
    return tokens
