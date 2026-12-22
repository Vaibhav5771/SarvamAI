import pytest

from cost import estimate_paise, log_usage
from db import init_db


def test_estimate_paise_tts_within_published_band():
    # ₹2.60-3.00 per 1,000 chars -> 0.26-0.30 paise/char
    paise = estimate_paise("text-to-speech", "chars", 250)
    assert 250 * 0.26 <= paise <= 250 * 0.30


def test_estimate_paise_chat_cached_input_is_cheaper_than_uncached():
    cached = estimate_paise("sarvam-105b-conversations", "cached_input_tokens", 2000)
    uncached = estimate_paise("sarvam-105b-conversations", "input_tokens", 2000)
    assert cached < uncached


def test_estimate_paise_unknown_service_raises():
    with pytest.raises(ValueError):
        estimate_paise("not-a-real-service", "tokens", 100)


def test_log_usage_writes_a_row_and_returns_it(tmp_path):
    conn = init_db(tmp_path / "app.db")
    result = log_usage(conn, service="text-to-speech", unit_type="chars", units=250)

    assert result["est_paise"] > 0
    row = conn.execute("SELECT * FROM usage_log WHERE id = ?", (result["id"],)).fetchone()
    assert row["service"] == "text-to-speech"
    assert row["units"] == 250
    assert row["est_paise"] == pytest.approx(result["est_paise"])
    assert row["turn_id"] is None


def test_log_usage_links_to_a_turn_id(tmp_path):
    conn = init_db(tmp_path / "app.db")
    result = log_usage(conn, service="sarvam-prism", unit_type="input_tokens", units=150, turn_id=42)
    row = conn.execute("SELECT * FROM usage_log WHERE id = ?", (result["id"],)).fetchone()
    assert row["turn_id"] == 42
