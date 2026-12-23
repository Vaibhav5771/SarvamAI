from books_repo import insert_book
from db import init_db
from progress_repo import get_progress, list_progress, save_progress


def _seed(tmp_path):
    conn = init_db(tmp_path / "app.db")
    for user in ("u1", "u2"):
        conn.execute("INSERT INTO users (clerk_user_id, created_at) VALUES (?, 'x')", (user,))
    return conn, insert_book(conn, title="B", source="gutenberg", pages=["p1", "p2", "p3"])


def test_bookmark_follows_the_reader_but_furthest_page_only_grows(tmp_path):
    conn, book_id = _seed(tmp_path)
    assert get_progress(conn, user_id="u1", book_id=book_id) is None

    save_progress(conn, user_id="u1", book_id=book_id, page=3)
    row = save_progress(conn, user_id="u1", book_id=book_id, page=2)

    assert (row["last_page"], row["max_page"]) == (2, 3)


def test_progress_is_user_scoped(tmp_path):
    conn, book_id = _seed(tmp_path)
    save_progress(conn, user_id="u1", book_id=book_id, page=2)

    assert get_progress(conn, user_id="u2", book_id=book_id) is None
    assert list_progress(conn, user_id="u2") == {}
    assert list_progress(conn, user_id="u1")[book_id]["last_page"] == 2
