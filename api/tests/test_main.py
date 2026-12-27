import os

import pytest
from fastapi.testclient import TestClient

from auth import get_current_user_id
from books_repo import insert_book
from cost import log_usage
from db import get_connection
from main import app
from seed import import_gutenberg_book

# Contract-shape tests exercise route *behavior*, not Clerk verification
# itself (that's test_auth.py) — so they run as a fixed authenticated user.
app.dependency_overrides[get_current_user_id] = lambda: "test_user"


def test_health_ok():
    with TestClient(app) as client:
        resp = client.get("/health")
        assert resp.status_code == 200
        assert resp.json() == {"ok": True}


def test_health_cors_allows_web_origin():
    with TestClient(app) as client:
        resp = client.get("/health", headers={"Origin": "http://localhost:3000"})
        assert resp.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_cors_preflight_allows_authorization_header():
    with TestClient(app) as client:
        resp = client.options(
            "/health",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "authorization",
            },
        )
        assert resp.status_code == 200
        allowed = resp.headers.get("access-control-allow-headers", "").lower()
        assert "authorization" in allowed


def test_protected_route_without_auth_returns_401():
    # Real check, not the dependency override below: no Authorization header,
    # no override -> Clerk's own verification runs and rejects it.
    app.dependency_overrides.pop(get_current_user_id, None)
    try:
        with TestClient(app) as client:
            resp = client.get("/books/1/pages")
            assert resp.status_code == 401
    finally:
        app.dependency_overrides[get_current_user_id] = lambda: "test_user"


def test_stub_routes_match_contract_shape():
    conn = get_connection(os.environ["DATABASE_PATH"])
    book_id = insert_book(conn, title="Test Book", source="gutenberg", pages=["p1", "p2", "p3"])
    conn.close()

    with TestClient(app) as client:
        shelf = client.get("/books").json()
        assert any(b["book_id"] == book_id and b["title"] == "Test Book" for b in shelf)

        upload = client.post(
            "/books/upload", files={"file": ("test.txt", b"hello", "text/plain")}
        )
        assert (upload.status_code, upload.json()["detail"]) == (422, "not_pdf")  # see test_uploads.py

        status = client.get(f"/books/{book_id}/status").json()
        assert (status["state"], status["pages_done"]) == ("ready", 3)

        pages = client.get(f"/books/{book_id}/pages", params={"from": 1, "to": 2}).json()
        assert [p["page_no"] for p in pages] == [1, 2]
        assert {"page_no", "source_page", "text"} <= set(pages[0])

        assert client.get("/books/999/status").status_code == 404
        assert client.get("/books/999/pages").status_code == 404

        # /ask is real as of P5, not a fixture stub — see test_ask_integration.py
        # for its contract shape and refusal-gate behavior against real excerpts.

        # /reply and /memory are real as of P7 -- see test_reply.py.
        assert client.get(f"/books/{book_id}/memory").json() == []
        assert client.get(f"/books/{book_id}/history").json() == []
        assert client.get(f"/books/{book_id}/due").json()


def test_no_reader_can_put_a_book_in_everybodys_library():
    with TestClient(app) as client:
        assert client.post("/books/import", json={"gutenberg_id": 2680}).status_code in (404, 405)


@pytest.mark.network
def test_real_gutenberg_import_round_trip():
    with TestClient(app) as client:
        conn = get_connection(os.environ["DATABASE_PATH"])
        book_id = import_gutenberg_book(conn, 2680, "Meditations")
        conn.close()

        status = client.get(f"/books/{book_id}/status").json()
        assert status["state"] == "ready"
        assert status["pages_done"] > 200  # Meditations is ~278 pages at ~1,500 chars/page

        first_page = client.get(f"/books/{book_id}/pages", params={"from": 1, "to": 1}).json()[0]
        assert "licence" not in first_page["text"].lower()
        assert "license" not in first_page["text"].lower()


def test_one_fake_call_appears_in_usage_log():
    with TestClient(app) as client:
        client.get("/health")  # triggers lifespan startup, which creates the schema

    # A separate connection to the same file, the way a route handler's
    # per-request connection will work from P3 onward (see main.py's note
    # on app.state.db — one shared connection breaks across threadpool threads).
    conn = get_connection(os.environ["DATABASE_PATH"])
    # Other tests (real network ones especially) share this same DB file and
    # log their own real usage_log rows — fetch this call's own row by id,
    # not "whatever's first in the table".
    logged = log_usage(conn, service="text-to-speech", unit_type="chars", units=42)

    row = conn.execute("SELECT * FROM usage_log WHERE id = ?", (logged["id"],)).fetchone()
    assert row is not None
    assert row["service"] == "text-to-speech"
    conn.close()
