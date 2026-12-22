import sqlite3

import pytest

from db import TABLES, init_db


def test_init_db_creates_all_tables(tmp_path):
    conn = init_db(tmp_path / "app.db")
    names = {
        row["name"]
        for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        )
    }
    for table in TABLES:
        assert table in names


def test_init_db_is_idempotent(tmp_path):
    db_path = tmp_path / "app.db"
    init_db(db_path)
    conn = init_db(db_path)  # must not raise on re-run
    assert conn.execute("SELECT 1").fetchone()[0] == 1


def test_foreign_keys_enforced(tmp_path):
    conn = init_db(tmp_path / "app.db")
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute(
            "INSERT INTO books (title, source, owner_user_id, n_pages) "
            "VALUES ('X', 'upload', 'missing_user', 1)"
        )
        conn.commit()
