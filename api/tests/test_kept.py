import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from auth import get_current_user_id
from db import get_connection, init_db
from deps import get_db
from kept_repo import keep_book, list_kept
from routes import kept


@pytest.fixture
def conn(tmp_path):
    conn = init_db(tmp_path / "app.db")
    for user in ("u1", "u2"):
        conn.execute("INSERT INTO users (clerk_user_id, created_at) VALUES (?, 'x')", (user,))
    conn.commit()
    return conn


def _keep(conn, user="u1", **marks):
    return keep_book(conn, **{"user_id": user, "title": "Emma", "author": "Austen", "on_shelf": True, "favourite": False, **marks})


def test_marks_are_updated_in_place(conn):
    _keep(conn)
    _keep(conn, favourite=True)
    assert list_kept(conn, user_id="u1") == [{"title": "Emma", "author": "Austen", "on_shelf": True, "favourite": True}]


def test_a_book_with_no_mark_left_is_forgotten(conn):
    _keep(conn)
    _keep(conn, on_shelf=False)
    assert list_kept(conn, user_id="u1") == []


def test_kept_books_are_user_scoped(conn):
    _keep(conn)
    _keep(conn, user="u2", on_shelf=False)
    assert list_kept(conn, user_id="u2") == []
    assert len(list_kept(conn, user_id="u1")) == 1


def test_routes_store_and_refuse(conn, tmp_path):
    app = FastAPI()
    app.include_router(kept.router)

    def db():
        c = get_connection(tmp_path / "app.db")
        try:
            yield c
        finally:
            c.close()

    app.dependency_overrides[get_db] = db
    app.dependency_overrides[get_current_user_id] = lambda: "u1"
    client = TestClient(app)
    book = {"title": "Dracula", "author": "Stoker", "on_shelf": False, "favourite": True}
    assert client.put("/kept", json=book).json() == book
    assert client.get("/kept").json() == [book]
    for bad in ({"title": ""}, {"author": None}, {"on_shelf": 1}, {"favourite": None}, {"title": "x" * 201}):
        assert client.put("/kept", json={**book, **bad}).status_code == 400
    assert client.get("/kept").json() == [book]


def test_kept_needs_a_session():
    app = FastAPI()
    app.include_router(kept.router)
    assert TestClient(app).get("/kept").status_code == 401
