from books_repo import insert_book
from db import init_db
from memory_repo import correct_memory, forget_memory, list_memory, remember
from turns_repo import create_turn, list_turns, set_turn_answer


def _seed(tmp_path):
    conn = init_db(tmp_path / "app.db")
    for user in ("u1", "u2"):
        conn.execute("INSERT INTO users (clerk_user_id, created_at) VALUES (?, 'x')", (user,))
    return conn, insert_book(conn, title="B", source="gutenberg", pages=["p1"])


def test_history_is_filtered_searched_and_user_scoped(tmp_path):
    conn, book_id = _seed(tmp_path)
    for question, grounding in [("about anger", "from_book"), ("about 100%", "not_found")]:
        turn_id = create_turn(
            conn, user_id="u1", book_id=book_id, page_no=1, question=question, selected_text=None
        )
        set_turn_answer(conn, turn_id, answer="a", grounding=grounding)

    def questions(**kwargs):
        return [t["question"] for t in list_turns(conn, book_id=book_id, **kwargs)]

    assert questions(user_id="u1") == ["about 100%", "about anger"]
    assert questions(user_id="u1", kind="from_book") == ["about anger"]
    assert questions(user_id="u1", q="ANGER") == ["about anger"]
    assert questions(user_id="u1", q="%") == ["about 100%"]
    assert questions(user_id="u2") == []
    assert list_turns(conn, user_id="u1", book_id=book_id)[0]["pages"] == []


def test_only_the_owner_can_change_a_memory(tmp_path):
    conn, book_id = _seed(tmp_path)
    remember(conn, user_id="u1", book_id=book_id, fact="f", confidence=0.9, page_no=1)
    memory_id = list_memory(conn, user_id="u1", book_id=book_id)[0]["id"]

    assert not correct_memory(conn, memory_id, user_id="u2", book_id=book_id, fact="x")
    assert not forget_memory(conn, memory_id, user_id="u2", book_id=book_id)
    assert correct_memory(conn, memory_id, user_id="u1", book_id=book_id, fact="g")
    assert list_memory(conn, user_id="u1", book_id=book_id)[0]["fact"] == "g"
    assert forget_memory(conn, memory_id, user_id="u1", book_id=book_id)
