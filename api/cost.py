"""Usage ledger: every Sarvam call is logged here before it's trusted.

Rates are midpoints of the published ranges in the build plan (est_paise is
an estimate, reconciled against the dashboard's real billing, not a quote).
"""

import sqlite3
from datetime import datetime, timezone

import config

# Rupees per unit.
PRICE_INR_PER_UNIT: dict[tuple[str, str], float] = {
    ("sarvam-105b-conversations", "input_tokens"): 10 / 1_000_000,
    ("sarvam-105b-conversations", "cached_input_tokens"): 0.25 / 1_000_000,
    ("sarvam-105b-conversations", "output_tokens"): 25 / 1_000_000,
    ("embeddinggemma-2", "input_tokens"): 2 / 1_000_000,
    ("sarvam-prism", "input_tokens"): 4 / 1_000_000,
    ("speech-to-text", "seconds"): 0.435 / 60,  # midpoint ₹0.38-0.49/min
    ("text-to-speech", "chars"): 2.80 / 1_000,  # midpoint ₹2.60-3.00/1,000 chars
    ("audiobook", "chars"): 2.80 / 1_000,  # the same voice service, counted apart: it has a daily limit
    ("doc-ai-parse", "pages"): 0.4375,  # midpoint ₹0.375-0.50/page
}


def estimate_paise(service: str, unit_type: str, units: float) -> float:
    try:
        rate_inr = PRICE_INR_PER_UNIT[(service, unit_type)]
    except KeyError:
        raise ValueError(f"no pricing for service={service!r} unit_type={unit_type!r}") from None
    return rate_inr * units * 100


def log_usage(
    conn: sqlite3.Connection,
    *,
    service: str,
    unit_type: str,
    units: float,
    turn_id: int | None = None,
) -> dict:
    est_paise = estimate_paise(service, unit_type, units)
    ts = datetime.now(timezone.utc).isoformat()
    cur = conn.execute(
        "INSERT INTO usage_log (service, units, unit_type, est_paise, turn_id, ts) "
        "VALUES (?, ?, ?, ?, ?, ?)",
        (service, units, unit_type, est_paise, turn_id, ts),
    )
    conn.commit()
    return {
        "id": cur.lastrowid,
        "service": service,
        "units": units,
        "unit_type": unit_type,
        "est_paise": est_paise,
        "turn_id": turn_id,
        "ts": ts,
    }


def within_budget(conn: sqlite3.Connection) -> bool:
    """May Sarvam still be asked today? Requests already under way can carry it a little over the limit."""
    today = datetime.now(timezone.utc).date().isoformat()
    spent = conn.execute("SELECT COALESCE(SUM(est_paise), 0) FROM usage_log WHERE ts >= ?", (today,)).fetchone()[0]
    return spent < config.DAILY_SPEND_INR * 100
