#!/usr/bin/env python3
"""Stops this machine before Google Cloud costs more than a few rupees in a month. Run every 5 minutes, as root.

Two things are asked, as either can be the first to know:
- this machine's own count of what it sent. Traffic is the only thing here that can cost, and Google's
  figures come hours late, sometimes more than a day;
- Google's budget, whose messages arrive in Pub/Sub. That is the real bill, whatever it is for.

A stopped machine costs nothing: its disk and its address are within the free tier. See README.md for starting it again.
"""

import base64
import json
import os
import subprocess
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

GIB = 1024**3
FREE_GIB = 1  # a month, out of a US region
INR_PER_GIB = 11.093  # Google's price list, 27 Dec 2026: to India, Europe and the Americas
STATE = Path("/var/lib/smriti-guard/state.json")
METADATA = "http://metadata.google.internal/computeMetadata/v1/"


def month_of(now: datetime) -> str:
    """Google's months begin at midnight in California: 07:00 UTC in summer, 08:00 in winter. An hour early does no harm."""
    return (now.astimezone(timezone.utc) - timedelta(hours=7)).strftime("%Y-%m")


def count(state: dict, counter: int, month: str) -> dict:
    """The kernel's counter starts at 0 with the machine, so what was sent is kept here."""
    seen = state.get("seen", 0)
    new = counter - seen if counter >= seen else counter
    before = state.get("sent", 0) if state.get("month", month) == month else 0
    return {"month": month, "seen": counter, "sent": before + new}


def traffic_inr(sent: float) -> float:
    return max(0.0, sent / GIB - FREE_GIB) * INR_PER_GIB


def reached(messages: list[dict], now: datetime) -> str | None:
    """Why Google's budget says to stop, or None. Messages come late, twice and out of order."""
    for m in messages:
        try:
            told = json.loads(base64.b64decode(m["message"]["data"]))
            start = datetime.fromisoformat(told["costIntervalStart"].replace("Z", "+00:00"))
            if month_of(start) == month_of(now) and told["costAmount"] >= told["budgetAmount"]:
                return f"Google's budget is reached: {told['costAmount']} of {told['budgetAmount']}"
        except (KeyError, TypeError, ValueError):
            continue
    return None


def _get(url: str, headers: dict, body: dict | None = None) -> bytes:
    data = json.dumps(body).encode() if body is not None else None
    with urllib.request.urlopen(urllib.request.Request(url, data, headers), timeout=20) as answer:
        return answer.read()


def budget_messages(subscription: str) -> list[dict]:
    token = json.loads(_get(METADATA + "instance/service-accounts/default/token", {"Metadata-Flavor": "Google"}))["access_token"]
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    base = f"https://pubsub.googleapis.com/v1/{subscription}"
    got = json.loads(_get(f"{base}:pull", headers, {"maxMessages": 100, "returnImmediately": True})).get("receivedMessages", [])
    if got:
        _get(f"{base}:acknowledge", headers, {"ackIds": [m["ackId"] for m in got]})
    return got


def main() -> None:
    now = datetime.now(timezone.utc)
    limit = float(os.environ.get("LIMIT_INR", "5"))
    counter = sum(int(p.read_text()) for p in Path("/sys/class/net").glob("en*/statistics/tx_bytes"))
    state = count(json.loads(STATE.read_text()) if STATE.exists() else {}, counter, month_of(now))
    STATE.parent.mkdir(parents=True, exist_ok=True)
    fresh = STATE.with_suffix(".new")
    fresh.write_text(json.dumps(state))
    fresh.replace(STATE)

    cost = traffic_inr(state["sent"])
    why = f"traffic is reckoned at ₹{cost:.2f} of ₹{limit:g}" if cost >= limit else None
    try:
        got = budget_messages(os.environ["BUDGET_SUBSCRIPTION"])
        why = why or reached(got, now)
    except (OSError, KeyError, ValueError) as exc:  # the traffic is still counted
        print(f"the budget could not be asked: {type(exc).__name__} {exc}")
        got = []
    print(f"{state['month']}: {state['sent'] / GIB:.3f} GiB sent, ₹{cost:.2f}; {len(got)} budget messages")
    if why:
        print(f"stopping the machine: {why}", flush=True)
        if os.environ.get("DRY_RUN") != "1":
            subprocess.run(["systemctl", "poweroff"], check=True)


if __name__ == "__main__":
    main()
