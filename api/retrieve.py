"""numpy cosine retrieval. No vector store — 280 chunks is ~1MB of floats."""

import sqlite3

import numpy as np

from vectors_repo import load_vectors


def retrieve_top_k(conn: sqlite3.Connection, book_id: int, query_vector: list[float], k: int = 3) -> list[int]:
    """Top-k page_no by cosine similarity. Vectors are unit-length (embeddinggemma-2),
    so a dot product already IS cosine similarity."""
    pairs = load_vectors(conn, book_id)
    if not pairs:
        return []

    query = np.asarray(query_vector, dtype=np.float32)
    page_nos = [p for p, _ in pairs]
    matrix = np.stack([v for _, v in pairs])
    scores = matrix @ query

    order = np.argsort(-scores)[:k]
    return [page_nos[i] for i in order]
