"""SQLite schema and connection helper. Full schema written once, per the plan."""

import sqlite3
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    clerk_user_id TEXT PRIMARY KEY,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    title          TEXT NOT NULL,
    source         TEXT NOT NULL CHECK (source IN ('gutenberg', 'upload')),
    owner_user_id  TEXT REFERENCES users(clerk_user_id),
    n_pages        INTEGER
);

CREATE TABLE IF NOT EXISTS pages (
    book_id     INTEGER NOT NULL REFERENCES books(id),
    page_no     INTEGER NOT NULL,
    source_page TEXT,
    text        TEXT NOT NULL,
    PRIMARY KEY (book_id, page_no)
);

CREATE TABLE IF NOT EXISTS chunks (
    book_id INTEGER NOT NULL REFERENCES books(id),
    page_no INTEGER NOT NULL,
    text    TEXT NOT NULL,
    PRIMARY KEY (book_id, page_no)
);

CREATE TABLE IF NOT EXISTS vectors (
    book_id INTEGER NOT NULL REFERENCES books(id),
    page_no INTEGER NOT NULL,
    vec     BLOB NOT NULL,
    PRIMARY KEY (book_id, page_no)
);

CREATE TABLE IF NOT EXISTS turns (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       TEXT NOT NULL REFERENCES users(clerk_user_id),
    book_id       INTEGER NOT NULL REFERENCES books(id),
    page_no       INTEGER,
    question      TEXT,
    answer        TEXT,
    grounding     TEXT CHECK (grounding IN ('from_book', 'partial', 'not_found')),
    selected_text TEXT,
    turn_back     TEXT,
    reply         TEXT,
    score         REAL,
    due_at        TEXT,
    ts            TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_turns_user_book ON turns(user_id, book_id);

CREATE TABLE IF NOT EXISTS memory (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id        TEXT NOT NULL REFERENCES users(clerk_user_id),
    book_id        INTEGER NOT NULL REFERENCES books(id),
    fact           TEXT NOT NULL,
    confidence     REAL,
    page_no        INTEGER,
    last_asked_at  TEXT,
    interval_days  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_memory_user_book ON memory(user_id, book_id);

CREATE TABLE IF NOT EXISTS audio (
    hash          TEXT PRIMARY KEY,
    text          TEXT NOT NULL,
    speaker       TEXT,
    language_code TEXT,
    path          TEXT NOT NULL,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS usage_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    service    TEXT NOT NULL,
    units      REAL NOT NULL,
    unit_type  TEXT NOT NULL,
    est_paise  REAL NOT NULL,
    turn_id    INTEGER,
    ts         TEXT NOT NULL
);
"""


def get_connection(db_path: str | Path) -> sqlite3.Connection:
    path = Path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db(db_path: str | Path) -> sqlite3.Connection:
    conn = get_connection(db_path)
    conn.executescript(SCHEMA)
    conn.commit()
    return conn


TABLES = (
    "users", "books", "pages", "chunks", "vectors",
    "turns", "memory", "audio", "usage_log",
)
