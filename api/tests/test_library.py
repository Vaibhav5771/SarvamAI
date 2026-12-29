import json
import threading
import time
from pathlib import Path
from urllib.parse import urlparse

import pytest
from fastapi.testclient import TestClient

import config
import embed_service
import main
import narration
import seed
from auth import get_current_user_id
from books_repo import get_book, insert_book, list_books
from db import get_connection, init_db
from library import LIBRARY, RECORDINGS

SHELVES = {t for books in json.loads((Path(__file__).parents[1] / "hall_books.json").read_text(encoding="utf-8")).values() for t, _ in books}
FIRST_FOUR = {title for _, title in seed.SEED_BOOKS}


def _gutenberg(body: str) -> str:
    return f"*** START OF THE PROJECT GUTENBERG EBOOK X ***\n{body}\n*** END OF THE PROJECT GUTENBERG EBOOK X ***"


@pytest.fixture
def library(tmp_path, monkeypatch):
    """Three small books, of which the second is out of reach."""
    books = {t: {"title": t, "gutenberg": n, "author": f"{t} Author", "edition": "First", "starts": "It begins"} for t, n in (("Emma", [1]), ("Dracula", [2]), ("The Histories", [3, 4]))}
    asked = []

    def fetch(number):
        asked.append(number)
        if number == 2:
            raise OSError("away")
        return _gutenberg("[Illustration: a hat]\n\n" + "Contents. " * 200 + f"\n\nCHAPTER I\n\nIt begins with volume {number}. " + "And so on it goes. " * 400)

    monkeypatch.setattr(seed, "LIBRARY", books)
    monkeypatch.setattr(narration, "LIBRARY", books)
    monkeypatch.setattr(seed, "fetch_gutenberg_text", fetch)
    monkeypatch.setattr(seed, "PAUSE_S", 0)
    path = tmp_path / "app.db"
    init_db(path).close()
    return path, asked


def test_every_book_is_on_a_shelf_and_none_twice():
    assert SHELVES == FIRST_FOUR | set(LIBRARY), "a title nobody can read has no place on a shelf"
    assert not FIRST_FOUR & set(LIBRARY)
    assert set(RECORDINGS) <= FIRST_FOUR | set(LIBRARY)
    for book in LIBRARY.values():
        assert book["gutenberg"] and book["author"] and book["edition"] and book["starts"]


def test_recordings_come_from_archive_org_only():
    for parts in RECORDINGS.values():
        for name, seconds, url in parts:
            where = urlparse(url)
            assert name and seconds > 0
            assert (where.scheme, where.netloc) == ("https", "archive.org") and where.path.endswith(".mp3")


def test_the_import_goes_on_past_a_failure_and_repeats_nothing(library):
    path, asked = library
    conn = get_connection(path)
    insert_book(conn, title="Walden", source="gutenberg", pages=["When I wrote"])
    seed.seed_library(path)
    assert [b["title"] for b in list_books(conn)] == ["Walden", "Emma", "The Histories"]
    asked.clear()
    seed.seed_library(path)
    assert asked == [2], "only the one that failed is tried again"
    assert len(list_books(conn)) == 3
    assert conn.execute("SELECT COUNT(*) FROM vectors").fetchone()[0] == 0 == conn.execute("SELECT COUNT(*) FROM usage_log").fetchone()[0]


def test_a_readers_own_book_of_that_name_does_not_stand_in_for_it(library):
    path, _ = library
    conn = get_connection(path)
    conn.execute("INSERT INTO users VALUES ('u', '')")
    conn.execute("INSERT INTO books (title, source, owner_user_id, n_pages, state) VALUES ('Emma', 'upload', 'u', 1, 'saved')")
    conn.commit()
    seed.seed_library(path)
    assert "Emma" in [b["title"] for b in list_books(conn)]


def test_a_book_is_cut_into_pages_worth_paying_for_and_read_out_from_its_beginning(library):
    path, _ = library
    seed.seed_library(path)
    conn = get_connection(path)
    book = next(b for b in list_books(conn) if b["title"] == "The Histories")
    pages = [r["text"] for r in conn.execute("SELECT text FROM pages WHERE book_id = ? ORDER BY page_no", (book["id"],))]
    assert max(map(len, pages)) <= 4000 and "Illustration" not in "".join(pages)
    assert "volume 3" in "".join(pages) and "volume 4" in "".join(pages)
    assert book["begins"] == narration.begins(book) == next(n for n, p in enumerate(pages, 1) if "It begins" in p)
    assert narration.find_page(conn, book["id"], 0) == book["begins"]
    assert narration.original(conn, book["id"], book["begins"]).startswith("It begins with volume 3")
    assert get_book(conn, book["id"])["author"] == "The Histories Author"


def test_the_server_answers_while_the_books_still_come(tmp_path, monkeypatch):
    coming, came = threading.Event(), threading.Event()

    def slow(path):
        coming.set()
        came.wait(20)

    monkeypatch.setattr(config, "SEED_ON_BOOT", True)
    monkeypatch.setattr(config, "DATABASE_PATH", str(tmp_path / "app.db"))
    monkeypatch.setattr(main, "seed_if_empty", lambda conn: None)
    monkeypatch.setattr(main, "seed_companion", lambda conn: None, raising=False)
    monkeypatch.setattr(main, "seed_library", slow)
    try:
        with TestClient(main.app) as client:
            assert coming.wait(5)
            assert client.get("/health").json() == {"ok": True}
    finally:
        came.set()


def test_two_first_questions_pay_for_a_book_once(tmp_path, monkeypatch):
    path = tmp_path / "app.db"
    book_id = insert_book(init_db(path), title="Emma", source="gutenberg", pages=["a", "b"])
    paid = []

    def embed(title, texts):
        paid.append(title)
        time.sleep(0.2)
        return [[0.0] * 768 for _ in texts], 7

    monkeypatch.setattr(embed_service, "embed_pages", embed)
    got = []
    threads = [threading.Thread(target=lambda: got.append(embed_service.ensure_book_embedded(get_connection(path), book_id, "Emma"))) for _ in range(2)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert (paid, sorted(got)) == (["Emma"], [0, 7])


def test_the_routes_know_the_recording(tmp_path, monkeypatch):
    path = tmp_path / "app.db"
    monkeypatch.setattr(config, "DATABASE_PATH", str(path))
    conn = init_db(path)
    emma = insert_book(conn, title="Emma", source="gutenberg", pages=["Emma Woodhouse, handsome"], author="Jane Austen", edition="Project Gutenberg", begins=1)
    other = insert_book(conn, title="Unheard", source="gutenberg", pages=["x"])
    monkeypatch.setitem(main.app.dependency_overrides, get_current_user_id, lambda: "u")
    with TestClient(main.app) as client:
        first, second = client.get("/books").json()
        assert (first["author"], first["edition"], first["recorded"], first["own"]) == ("Jane Austen", "Project Gutenberg", True, False)
        assert (second["author"], second["recorded"]) == (None, False)
        parts = client.get(f"/books/{emma}/recording").json()
        assert len(parts) == len(RECORDINGS["Emma"]) and set(parts[0]) == {"title", "seconds", "url"}
        assert client.get(f"/books/{other}/recording").status_code == 404


def test_a_whole_book_is_sent_small(tmp_path, monkeypatch):
    path = tmp_path / "app.db"
    monkeypatch.setattr(config, "DATABASE_PATH", str(path))
    pages = [f"Page {n}. " + "“Well, Prince, so Genoa and Lucca…” " * 30 for n in range(1, 101)]
    book_id = insert_book(init_db(path), title="War and Peace", source="gutenberg", pages=pages)
    monkeypatch.setitem(main.app.dependency_overrides, get_current_user_id, lambda: "u")
    with TestClient(main.app) as client:
        small = client.get(f"/books/{book_id}/pages?from=1&to=100")
        plain = client.get(f"/books/{book_id}/pages?from=1&to=100", headers={"Accept-Encoding": "identity"})
        assert small.headers["content-encoding"] == "gzip" and "content-encoding" not in plain.headers
        assert small.json() == plain.json() and [p["text"] for p in small.json()] == pages
        assert int(small.headers["content-length"]) < len(plain.content) / 3
