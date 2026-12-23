from books_repo import get_book, get_pages, insert_book, list_books
from db import init_db


def test_insert_book_stores_pages_and_chunks_together(tmp_path):
    conn = init_db(tmp_path / "app.db")

    book_id = insert_book(conn, title="Meditations", source="gutenberg", pages=["p1", "p2", "p3"])

    book = get_book(conn, book_id)
    assert book["title"] == "Meditations"
    assert book["source"] == "gutenberg"
    assert book["n_pages"] == 3

    pages = get_pages(conn, book_id, 1, 3)
    assert [p["text"] for p in pages] == ["p1", "p2", "p3"]
    assert [p["page_no"] for p in pages] == [1, 2, 3]
    # source_page == page_no for Gutenberg plain text — there's no other
    # "source" page number to diverge from (unlike a PDF upload in P10).
    assert [p["source_page"] for p in pages] == ["1", "2", "3"]

    chunks = conn.execute(
        "SELECT page_no, text FROM chunks WHERE book_id = ? ORDER BY page_no", (book_id,)
    ).fetchall()
    assert [c["text"] for c in chunks] == ["p1", "p2", "p3"]


def test_get_pages_respects_the_range(tmp_path):
    conn = init_db(tmp_path / "app.db")
    book_id = insert_book(conn, title="T", source="gutenberg", pages=[f"p{i}" for i in range(1, 11)])

    pages = get_pages(conn, book_id, 3, 5)

    assert [p["page_no"] for p in pages] == [3, 4, 5]


def test_list_books_returns_every_seeded_book(tmp_path):
    conn = init_db(tmp_path / "app.db")
    insert_book(conn, title="A", source="gutenberg", pages=["x"])
    insert_book(conn, title="B", source="gutenberg", pages=["y", "z"])

    books = list_books(conn)

    assert {b["title"] for b in books} == {"A", "B"}
    assert {b["n_pages"] for b in books} == {1, 2}
