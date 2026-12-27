"""Clerk session verification, as a FastAPI dependency.

Networked JWKS fetch, RS256, cached in memory 5 min by clerk_backend_api's
own Cache (see its security/cache.py — nothing to configure here). Every
protected route depends on get_current_user_id; /health is the only public
route and skips this entirely.
"""

import sqlite3
from datetime import datetime, timezone

from clerk_backend_api import AuthenticateRequestOptions, Clerk
from fastapi import Depends, HTTPException, Request

import config
from books_repo import get_book, may_read
from deps import get_db

_clerk = Clerk(bearer_auth=config.CLERK_SECRET_KEY)


def get_current_user_id(request: Request, db: sqlite3.Connection = Depends(get_db)) -> str:
    return user_id_of(request, db)


def user_id_of(request, db: sqlite3.Connection) -> str:
    """Any object with `headers` will do, so /listen can check a token that came
    as a message: a browser can't put headers on a WebSocket."""
    request_state = _clerk.authenticate_request(
        request,
        AuthenticateRequestOptions(authorized_parties=[config.WEB_ORIGIN]),
    )
    if not request_state.is_signed_in or not request_state.payload:
        raise HTTPException(status_code=401, detail="unauthenticated")

    user_id = request_state.payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="unauthenticated")

    # Upsert on first authenticated request — users has no separate signup step.
    db.execute(
        "INSERT INTO users (clerk_user_id, created_at) VALUES (?, ?) "
        "ON CONFLICT(clerk_user_id) DO NOTHING",
        (user_id, datetime.now(timezone.utc).isoformat()),
    )
    db.commit()
    return user_id


def readable_book(book_id: int, user_id: str = Depends(get_current_user_id), db: sqlite3.Connection = Depends(get_db)) -> dict:
    """Stands before every route of one book: the library's own, or one this reader brought. Of anybody
    else's they aren't even told that it exists."""
    book = get_book(db, book_id)
    if not may_read(book, user_id):
        raise HTTPException(status_code=404, detail="book not found")
    return book
