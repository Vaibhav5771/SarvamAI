"""Seed 3-4 titles on boot — classic public-domain non-fiction with a clear
"apply this to your life" angle, which is what the turn-back feature needs.
Not specified by the plan; a judgment call, easy to swap later.
"""

import sqlite3

from books_repo import insert_book, list_books
from cost import log_usage
from embed_service import ensure_book_embedded
from ingest.gutenberg import fetch_gutenberg_text, strip_boilerplate
from ingest.paginate import paginate

SEED_BOOKS = [
    (2680, "Meditations"),
    (132, "The Art of War"),
    (205, "Walden"),
    (1232, "The Prince"),
]


def import_gutenberg_book(conn: sqlite3.Connection, gutenberg_id: int | str, title: str) -> int:
    raw = fetch_gutenberg_text(gutenberg_id)
    body = strip_boilerplate(raw)
    pages = paginate(body)
    book_id = insert_book(conn, title=title, source="gutenberg", pages=pages)

    # Eager, not lazy: seeded books are the demo books, so the first real
    # question shouldn't pay an embedding-latency tax.
    tokens = ensure_book_embedded(conn, book_id, title)
    if tokens:
        log_usage(conn, service="embeddinggemma-2", unit_type="input_tokens", units=tokens)

    return book_id


def seed_if_empty(conn: sqlite3.Connection) -> None:
    if list_books(conn):
        return
    for gutenberg_id, title in SEED_BOOKS:
        try:
            import_gutenberg_book(conn, gutenberg_id, title)
        except Exception as exc:  # noqa: BLE001 - seeding must not crash boot
            print(f"seed: failed to import {title!r} (gutenberg {gutenberg_id}): {exc}")
