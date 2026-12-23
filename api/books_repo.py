"""DB access for books/pages/chunks. One chunk per display page (see
ingest/paginate.py) so retrieval and citation share a unit."""

import sqlite3


def insert_book(conn: sqlite3.Connection, *, title: str, source: str, pages: list[str]) -> int:
    cur = conn.execute(
        "INSERT INTO books (title, source, owner_user_id, n_pages) VALUES (?, ?, NULL, ?)",
        (title, source, len(pages)),
    )
    book_id = cur.lastrowid
    for page_no, text in enumerate(pages, start=1):
        # Gutenberg plain text has no real page numbers of its own — our
        # pagination IS the source for it, unlike a PDF upload (P10) where
        # source_page must preserve the file's real printed page number.
        source_page = str(page_no)
        conn.execute(
            "INSERT INTO pages (book_id, page_no, source_page, text) VALUES (?, ?, ?, ?)",
            (book_id, page_no, source_page, text),
        )
        conn.execute(
            "INSERT INTO chunks (book_id, page_no, text) VALUES (?, ?, ?)",
            (book_id, page_no, text),
        )
    conn.commit()
    return book_id


def list_books(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute("SELECT id, title, source, n_pages FROM books ORDER BY id").fetchall()
    return [dict(r) for r in rows]


def get_book(conn: sqlite3.Connection, book_id: int) -> dict | None:
    row = conn.execute(
        "SELECT id, title, source, n_pages FROM books WHERE id = ?", (book_id,)
    ).fetchone()
    return dict(row) if row else None


def get_pages(conn: sqlite3.Connection, book_id: int, from_page: int, to_page: int) -> list[dict]:
    rows = conn.execute(
        "SELECT page_no, source_page, text FROM pages "
        "WHERE book_id = ? AND page_no BETWEEN ? AND ? ORDER BY page_no",
        (book_id, from_page, to_page),
    ).fetchall()
    return [dict(r) for r in rows]


def get_pages_by_numbers(conn: sqlite3.Connection, book_id: int, page_nos: list[int]) -> list[dict]:
    """Non-contiguous lookup for retrieval results — preserves relevance
    order (retrieve_top_k's order), not page order."""
    if not page_nos:
        return []
    placeholders = ",".join("?" * len(page_nos))
    rows = conn.execute(
        f"SELECT page_no, source_page, text FROM pages "
        f"WHERE book_id = ? AND page_no IN ({placeholders})",
        (book_id, *page_nos),
    ).fetchall()
    by_page = {row["page_no"]: dict(row) for row in rows}
    return [by_page[p] for p in page_nos if p in by_page]
