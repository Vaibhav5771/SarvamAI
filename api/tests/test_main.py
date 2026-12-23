import os

from fastapi.testclient import TestClient

from auth import get_current_user_id
from cost import log_usage
from db import get_connection
from main import app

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
    with TestClient(app) as client:
        assert client.post("/books/import", json={"gutenberg_id": "2680"}).json()["book_id"]

        upload = client.post(
            "/books/upload", files={"file": ("test.txt", b"hello", "text/plain")}
        ).json()
        assert {"book_id", "job_id"} <= set(upload)

        assert set(client.get("/books/1/status").json()) == {"state", "pages_done"}

        pages = client.get("/books/1/pages", params={"from": 1, "to": 1}).json()
        assert pages and {"page_no", "source_page", "text"} <= set(pages[0])

        ask = client.post(
            "/books/1/ask", json={"text": "hi", "lang": "hi-IN", "at_page": 1}
        ).json()
        assert {"turn_id", "grounding", "answer", "citations", "turn_back", "audio_url"} <= set(ask)

        reply = client.post("/books/1/reply", json={"text": "hi", "turn_id": 1}).json()
        assert {"score", "verdict_text", "memory_delta", "due_at"} <= set(reply)

        assert client.get("/books/1/memory").json()
        assert client.get("/books/1/history").json()
        assert client.get("/books/1/due").json()


def test_one_fake_call_appears_in_usage_log():
    with TestClient(app) as client:
        client.get("/health")  # triggers lifespan startup, which creates the schema

    # A separate connection to the same file, the way a route handler's
    # per-request connection will work from P3 onward (see main.py's note
    # on app.state.db — one shared connection breaks across threadpool threads).
    conn = get_connection(os.environ["DATABASE_PATH"])
    log_usage(conn, service="text-to-speech", unit_type="chars", units=42)

    row = conn.execute("SELECT * FROM usage_log").fetchone()
    assert row is not None
    assert row["service"] == "text-to-speech"
    conn.close()
