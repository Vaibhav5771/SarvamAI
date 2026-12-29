"""DB access for books/pages/chunks. One chunk per display page (see
ingest/paginate.py) so retrieval and citation share a unit."""

import sqlite3


def insert_book(
    conn: sqlite3.Connection, *, title: str, source: str, pages: list[str],
    author: str | None = None, edition: str | None = None, begins: int | None = None,
) -> int:
    """One of the library's own. Books readers bring come in through uploads.py."""
    cur = conn.execute(
        "INSERT INTO books (title, source, owner_user_id, n_pages, author, edition, begins) VALUES (?, ?, NULL, ?, ?, ?, ?)",
        (title, source, len(pages), author, edition, begins),
    )
    # Gutenberg plain text has no real page numbers of its own: our pagination IS
    # the source for it, unlike a PDF, whose own page labels are kept.
    store_pages(conn, cur.lastrowid, [(str(n), text) for n, text in enumerate(pages, start=1)])
    return cur.lastrowid


def store_pages(conn: sqlite3.Connection, book_id: int, pages: list[tuple[str, str]]) -> None:
    """(source_page, text) in order."""
    for page_no, (source_page, text) in enumerate(pages, start=1):
        conn.execute(
            "INSERT INTO pages (book_id, page_no, source_page, text) VALUES (?, ?, ?, ?)",
            (book_id, page_no, source_page, text),
        )
        conn.execute(
            "INSERT INTO chunks (book_id, page_no, text) VALUES (?, ?, ?)",
            (book_id, page_no, text),
        )
    conn.commit()


_FIELDS = "id, title, source, owner_user_id, n_pages, author, genre, about, lang, on_shelf, audiobook, state, pages_done, problem, edition, begins"


def list_books(conn: sqlite3.Connection, user_id: str | None = None) -> list[dict]:
    """The library's own, and those this reader brought and saved. Never anybody else's."""
    rows = conn.execute(
        f"SELECT {_FIELDS} FROM books WHERE owner_user_id IS NULL OR (owner_user_id = ? AND state = 'saved') ORDER BY id", (user_id,)
    ).fetchall()
    return [dict(r) for r in rows]


def get_book(conn: sqlite3.Connection, book_id: int) -> dict | None:
    """Whoever's it is: a route asks deps.readable_book first."""
    row = conn.execute(f"SELECT {_FIELDS} FROM books WHERE id = ?", (book_id,)).fetchone()
    return dict(row) if row else None


def may_read(book: dict | None, user_id: str) -> bool:
    return book is not None and book["owner_user_id"] in (None, user_id)


def known_as(book: dict) -> str:
    """The title under which the library knows more about a book (personas.py, narration.py). A reader's own "The Prince"
    is another edition, so it is known by none."""
    return book["title"] if book["owner_user_id"] is None else ""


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
