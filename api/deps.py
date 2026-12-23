"""Shared FastAPI dependencies."""

import sqlite3
from collections.abc import Iterator

import config
from db import get_connection


def get_db() -> Iterator[sqlite3.Connection]:
    """One connection per request — a connection shared across the app breaks
    once FastAPI runs sync routes on different threadpool threads."""
    conn = get_connection(config.DATABASE_PATH)
    try:
        yield conn
    finally:
        conn.close()
