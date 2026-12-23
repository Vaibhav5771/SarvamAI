"""Vector storage. 768 float32 per page, no vector store — SQLite BLOB."""

import sqlite3

import numpy as np


def store_vector(conn: sqlite3.Connection, book_id: int, page_no: int, vector: list[float]) -> None:
    arr = np.asarray(vector, dtype=np.float32)
    conn.execute(
        "INSERT INTO vectors (book_id, page_no, vec) VALUES (?, ?, ?) "
        "ON CONFLICT(book_id, page_no) DO UPDATE SET vec = excluded.vec",
        (book_id, page_no, arr.tobytes()),
    )


def has_vectors(conn: sqlite3.Connection, book_id: int) -> bool:
    row = conn.execute("SELECT 1 FROM vectors WHERE book_id = ? LIMIT 1", (book_id,)).fetchone()
    return row is not None


def load_vectors(conn: sqlite3.Connection, book_id: int) -> list[tuple[int, np.ndarray]]:
    rows = conn.execute(
        "SELECT page_no, vec FROM vectors WHERE book_id = ? ORDER BY page_no", (book_id,)
    ).fetchall()
    return [(row["page_no"], np.frombuffer(row["vec"], dtype=np.float32)) for row in rows]
