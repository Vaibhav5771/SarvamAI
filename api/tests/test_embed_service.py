import embed_service
from books_repo import insert_book
from db import init_db
from vectors_repo import has_vectors


def test_ensure_book_embedded_embeds_once(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = insert_book(conn, title="T", source="gutenberg", pages=["p1", "p2", "p3"])

    calls = []

    def fake_embed_pages(title, texts):
        calls.append((title, texts))
        return [[0.1] * 768 for _ in texts], 999

    monkeypatch.setattr(embed_service, "embed_pages", fake_embed_pages)

    tokens = embed_service.ensure_book_embedded(conn, book_id, "T")

    assert tokens == 999
    assert has_vectors(conn, book_id)
    assert calls[0] == ("T", ["p1", "p2", "p3"])


def test_ensure_book_embedded_is_a_noop_second_time(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "app.db")
    book_id = insert_book(conn, title="T", source="gutenberg", pages=["p1"])

    monkeypatch.setattr(
        embed_service, "embed_pages", lambda title, texts: ([[0.1] * 768] * len(texts), 50)
    )
    embed_service.ensure_book_embedded(conn, book_id, "T")

    monkeypatch.setattr(
        embed_service,
        "embed_pages",
        lambda *a: (_ for _ in ()).throw(AssertionError("should not re-embed")),
    )
    tokens = embed_service.ensure_book_embedded(conn, book_id, "T")

    assert tokens == 0
