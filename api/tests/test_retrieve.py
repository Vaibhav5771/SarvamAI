import numpy as np

from db import init_db
from retrieve import retrieve_top_k
from vectors_repo import has_vectors, store_vector


def _unit(vec: list[float]) -> list[float]:
    arr = np.asarray(vec, dtype=np.float32)
    return (arr / np.linalg.norm(arr)).tolist()


def test_retrieve_top_k_orders_by_cosine_similarity(tmp_path):
    conn = init_db(tmp_path / "app.db")
    conn.execute("INSERT INTO books (id, title, source, n_pages) VALUES (1, 'T', 'gutenberg', 3)")

    store_vector(conn, 1, 1, _unit([1, 0, 0]))
    store_vector(conn, 1, 2, _unit([0, 1, 0]))
    store_vector(conn, 1, 3, _unit([0.9, 0.1, 0]))  # closest to page 1

    query = _unit([1, 0, 0])
    top = retrieve_top_k(conn, 1, query, k=2)

    assert top == [1, 3]


def test_retrieve_top_k_respects_k(tmp_path):
    conn = init_db(tmp_path / "app.db")
    conn.execute("INSERT INTO books (id, title, source, n_pages) VALUES (1, 'T', 'gutenberg', 5)")
    for i in range(1, 6):
        store_vector(conn, 1, i, _unit([1, i * 0.01, 0]))

    assert len(retrieve_top_k(conn, 1, _unit([1, 0, 0]), k=3)) == 3


def test_retrieve_top_k_empty_book_returns_empty(tmp_path):
    conn = init_db(tmp_path / "app.db")
    assert retrieve_top_k(conn, 999, _unit([1, 0, 0])) == []


def test_store_vector_upsert_overwrites(tmp_path):
    conn = init_db(tmp_path / "app.db")
    conn.execute("INSERT INTO books (id, title, source, n_pages) VALUES (1, 'T', 'gutenberg', 1)")

    store_vector(conn, 1, 1, _unit([1, 0, 0]))
    store_vector(conn, 1, 1, _unit([0, 1, 0]))  # re-embed same page

    top = retrieve_top_k(conn, 1, _unit([0, 1, 0]), k=1)
    assert top == [1]
    assert has_vectors(conn, 1)
