from db import init_db
from turns_repo import create_turn, set_turn_answer


def _seed_user_and_book(conn):
    conn.execute("INSERT INTO users (clerk_user_id, created_at) VALUES ('u1', '2026-01-01')")
    conn.execute("INSERT INTO books (id, title, source, n_pages) VALUES (1, 'T', 'gutenberg', 10)")
    conn.commit()


def test_create_turn_then_set_answer(tmp_path):
    conn = init_db(tmp_path / "app.db")
    _seed_user_and_book(conn)

    turn_id = create_turn(
        conn, user_id="u1", book_id=1, page_no=5, question="What is virtue?", selected_text=None
    )
    set_turn_answer(conn, turn_id, answer="Living in accord with nature.", grounding="from_book")

    row = conn.execute("SELECT * FROM turns WHERE id = ?", (turn_id,)).fetchone()
    assert row["user_id"] == "u1"
    assert row["book_id"] == 1
    assert row["question"] == "What is virtue?"
    assert row["answer"] == "Living in accord with nature."
    assert row["grounding"] == "from_book"


def test_create_turn_stores_selected_text(tmp_path):
    conn = init_db(tmp_path / "app.db")
    _seed_user_and_book(conn)

    turn_id = create_turn(
        conn, user_id="u1", book_id=1, page_no=1, question="q", selected_text="a passage"
    )

    row = conn.execute("SELECT selected_text FROM turns WHERE id = ?", (turn_id,)).fetchone()
    assert row["selected_text"] == "a passage"
