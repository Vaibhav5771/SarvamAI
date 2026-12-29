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
    n_pages        INTEGER,
    -- only for a book a reader brought; NULL in the library's own
    author         TEXT,
    genre          TEXT,
    about          TEXT,
    lang           TEXT,    -- 'en' or 'other'
    on_shelf       INTEGER,
    audiobook      INTEGER,
    state          TEXT,    -- reading, draft, failed, saved
    pages_done     INTEGER,
    problem        TEXT,
    created_at     TEXT,
    -- only for the library's own, beyond the first four (library.py); the author is set too
    edition        TEXT,
    begins         INTEGER  -- the page the book itself begins on, after contents and introductions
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
    mode          TEXT,
    citations     TEXT,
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

CREATE TABLE IF NOT EXISTS reading_progress (
    user_id    TEXT NOT NULL REFERENCES users(clerk_user_id),
    book_id    INTEGER NOT NULL REFERENCES books(id),
    last_page  INTEGER NOT NULL,
    max_page   INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, book_id)
);

CREATE TABLE IF NOT EXISTS kept_books (
    user_id    TEXT NOT NULL REFERENCES users(clerk_user_id),
    title      TEXT NOT NULL,
    author     TEXT NOT NULL,
    on_shelf   INTEGER NOT NULL DEFAULT 0,
    favourite  INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, title, author)
);

CREATE TABLE IF NOT EXISTS audio (
    hash          TEXT PRIMARY KEY,
    text          TEXT NOT NULL,
    speaker       TEXT,
    language_code TEXT,
    path          TEXT NOT NULL,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS translations (
    book_id INTEGER NOT NULL REFERENCES books(id),
    page_no INTEGER NOT NULL,
    lang    TEXT NOT NULL,
    text    TEXT NOT NULL,
    PRIMARY KEY (book_id, page_no, lang)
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
    # FastAPI may open, use and close a request's connection on different
    # threadpool threads. Never concurrently: each request has its own.
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db(db_path: str | Path) -> sqlite3.Connection:
    conn = get_connection(db_path)
    conn.executescript(SCHEMA)
    _add_missing_columns(conn)
    # Whoever was reading these in is gone with the last server.
    conn.execute("UPDATE books SET state = 'failed', problem = 'interrupted' WHERE state = 'reading'")
    conn.commit()
    return conn


# No migration system: databases created before a column existed get it here.
_LATER_COLUMNS = {
    "turns": (("mode", "TEXT"), ("citations", "TEXT")),
    "books": (
        ("author", "TEXT"), ("genre", "TEXT"), ("about", "TEXT"), ("lang", "TEXT"), ("on_shelf", "INTEGER"), ("audiobook", "INTEGER"),
        ("state", "TEXT"), ("pages_done", "INTEGER"), ("problem", "TEXT"), ("created_at", "TEXT"),
        ("edition", "TEXT"), ("begins", "INTEGER"),
    ),
}


def _add_missing_columns(conn: sqlite3.Connection) -> None:
    for table, columns in _LATER_COLUMNS.items():
        have = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})")}
        for name, kind in columns:
            if name not in have:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {kind}")


TABLES = (
    "users", "books", "pages", "chunks", "vectors",
    "turns", "memory", "reading_progress", "kept_books", "translations", "audio", "usage_log",
)
