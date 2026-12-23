from clerk_backend_api.security.types import AuthStatus, RequestState
from fastapi import HTTPException, Request
import pytest

import auth
from db import init_db


def _fake_request() -> Request:
    return Request({"type": "http", "headers": [], "method": "GET", "path": "/"})


def test_signed_in_user_is_returned_and_upserted(tmp_path, monkeypatch):
    monkeypatch.setattr(
        auth._clerk,
        "authenticate_request",
        lambda request, options: RequestState(
            status=AuthStatus.SIGNED_IN, payload={"sub": "user_abc"}
        ),
    )
    db = init_db(tmp_path / "app.db")

    user_id = auth.get_current_user_id(_fake_request(), db)

    assert user_id == "user_abc"
    row = db.execute(
        "SELECT * FROM users WHERE clerk_user_id = ?", ("user_abc",)
    ).fetchone()
    assert row is not None


def test_signed_in_twice_does_not_duplicate_the_user_row(tmp_path, monkeypatch):
    monkeypatch.setattr(
        auth._clerk,
        "authenticate_request",
        lambda request, options: RequestState(
            status=AuthStatus.SIGNED_IN, payload={"sub": "user_abc"}
        ),
    )
    db = init_db(tmp_path / "app.db")

    auth.get_current_user_id(_fake_request(), db)
    auth.get_current_user_id(_fake_request(), db)

    count = db.execute(
        "SELECT COUNT(*) AS n FROM users WHERE clerk_user_id = ?", ("user_abc",)
    ).fetchone()["n"]
    assert count == 1


def test_signed_out_raises_401(tmp_path, monkeypatch):
    monkeypatch.setattr(
        auth._clerk,
        "authenticate_request",
        lambda request, options: RequestState(status=AuthStatus.SIGNED_OUT),
    )
    db = init_db(tmp_path / "app.db")

    with pytest.raises(HTTPException) as exc_info:
        auth.get_current_user_id(_fake_request(), db)
    assert exc_info.value.status_code == 401
