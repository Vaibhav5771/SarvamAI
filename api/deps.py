"""Shared FastAPI dependencies."""

import sqlite3
from collections.abc import Iterator

from fastapi import Depends, HTTPException

import config
from cost import within_budget
from db import get_connection


def get_db() -> Iterator[sqlite3.Connection]:
    """One connection per request — a connection shared across the app breaks
    once FastAPI runs sync routes on different threadpool threads."""
    conn = get_connection(config.DATABASE_PATH)
    try:
        yield conn
    finally:
        conn.close()


def can_spend(db: sqlite3.Connection = Depends(get_db)) -> None:
    """Stands before every route that asks Sarvam something."""
    if not within_budget(db):
        raise HTTPException(status_code=402, detail="day_spent")
