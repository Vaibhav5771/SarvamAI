"""Real network: embeddinggemma-2 + sarvam-prism + sarvam-105b-conversations
against a small custom book. Verifies the plan's literal P5 acceptance bar:
a cited sentence that genuinely contains the claim, a true refusal with no
chat call, and real costs in usage_log."""

import os

import pytest
from fastapi.testclient import TestClient

from auth import get_current_user_id
from books_repo import insert_book
from db import get_connection, init_db
from main import app

app.dependency_overrides[get_current_user_id] = lambda: "test_user"

PAGES = [
    "The mitochondria is the powerhouse of the cell. It converts nutrients into ATP, the energy currency cells use for almost everything they do.",
    "Photosynthesis happens in the chloroplast, where sunlight is converted into chemical energy stored as glucose.",
    "The nucleus holds the cell's DNA and controls gene expression, acting as the cell's control center.",
]


@pytest.fixture(scope="module")
def book_id():
    conn = init_db(os.environ["DATABASE_PATH"])
    # The dependency override below bypasses auth.py's real upsert, so the
    # "test_user" row (turns.user_id's FK target) has to be seeded here.
    conn.execute(
        "INSERT OR IGNORE INTO users (clerk_user_id, created_at) VALUES ('test_user', '2026-01-01')"
    )
    bid = insert_book(conn, title="Cell Biology Basics", source="gutenberg", pages=PAGES)
    conn.commit()
    conn.close()
    return bid


@pytest.mark.network
def test_answerable_question_cites_a_real_sentence(book_id):
    with TestClient(app) as client:
        resp = client.post(
            f"/books/{book_id}/ask",
            json={"text": "What is the powerhouse of the cell?", "lang": "en-IN", "at_page": 1},
        )
        assert resp.status_code == 200
        body = resp.json()

        assert body["grounding"] == "from_book"
        assert body["answer"]
        assert len(body["answer"]) <= 251  # ~250 chars, truncate_at_sentence allows the boundary char

        citation = body["citations"][0]
        # The literal P5 bar: the cited sentence must genuinely be in the book.
        assert citation["text"] in PAGES[citation["page_no"] - 1]

    conn = get_connection(os.environ["DATABASE_PATH"])
    turn_id = body["turn_id"]
    services = {
        row["service"] for row in conn.execute(
            "SELECT DISTINCT service FROM usage_log WHERE turn_id = ?", (turn_id,)
        )
    }
    conn.close()
    assert "sarvam-prism" in services
    assert "sarvam-105b-conversations" in services
    assert "embeddinggemma-2" in services


@pytest.mark.network
def test_unanswerable_question_refuses_with_no_chat_call(book_id):
    with TestClient(app) as client:
        resp = client.post(
            f"/books/{book_id}/ask",
            json={
                "text": "What is the capital city of a country that won the 2026 World Cup?",
                "lang": "en-IN",
                "at_page": 1,
            },
        )
        assert resp.status_code == 200
        body = resp.json()

        assert body["grounding"] == "not_found"
        assert body["citations"] == []

    conn = get_connection(os.environ["DATABASE_PATH"])
    turn_id = body["turn_id"]
    services = {
        row["service"] for row in conn.execute(
            "SELECT DISTINCT service FROM usage_log WHERE turn_id = ?", (turn_id,)
        )
    }
    conn.close()
    assert "sarvam-105b-conversations" not in services
    assert "sarvam-prism" in services
