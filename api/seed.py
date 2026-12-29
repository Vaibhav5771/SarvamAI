"""Seed 3-4 titles on boot — classic public-domain non-fiction with a clear
"apply this to your life" angle, which is what the turn-back feature needs.
Not specified by the plan; a judgment call, easy to swap later.
"""

import re
import sqlite3
import time
from pathlib import Path

from books_repo import insert_book, list_books
from cost import log_usage
from db import get_connection
from embed_service import ensure_book_embedded
from ingest.gutenberg import fetch_gutenberg_text, strip_boilerplate
from ingest.paginate import paginate
from ingest.pdf import Page, bound
from library import LIBRARY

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


_PICTURE = re.compile(r"\[Illustration[^\]]*\]")
PAUSE_S = 2  # Gutenberg asks programs to go slowly


def library_pages(texts: list[str]) -> list[str]:
    """The volumes of a work as one book. Its long paragraphs are cut, unlike the first four's: a page is
    what is paid for at a time, and what one search looks through."""
    whole = "\n\n".join(_PICTURE.sub("", strip_boilerplate(t)) for t in texts)
    return [p.text for p in bound([Page("", text) for text in paginate(whole)])]


def seed_library(db_path: str | Path) -> None:
    """Every book of library.py that isn't here yet. It takes some minutes, so it runs beside the server, on its own
    connection. One that fails is tried again at the next start. Nothing is asked of Sarvam: a book is
    made searchable when somebody opens it."""
    conn = get_connection(db_path)
    try:
        here = {b["title"] for b in list_books(conn)}
        for title, book in LIBRARY.items():
            if title in here:
                continue
            try:
                texts = []
                for number in book["gutenberg"]:
                    texts.append(fetch_gutenberg_text(number))
                    time.sleep(PAUSE_S)
                pages = library_pages(texts)
                begins = next((n for n, text in enumerate(pages, start=1) if book["starts"] in text), 1)
                insert_book(conn, title=title, source="gutenberg", pages=pages, author=book["author"], edition=book["edition"], begins=begins)
            except Exception as exc:  # noqa: BLE001 - the other books still come
                conn.rollback()
                print(f"seed: failed to import {title!r}: {exc}")
    finally:
        conn.close()
