import base64
import json
from datetime import datetime, timezone

import guard

GIB = 1024**3
DEC = datetime(2026, 12, 20, tzinfo=timezone.utc)


def message(cost, budget=5, start="2026-12-01T08:00:00Z"):
    body = {"costAmount": cost, "budgetAmount": budget, "costIntervalStart": start, "currencyCode": "INR"}
    return {"ackId": "a", "message": {"data": base64.b64encode(json.dumps(body).encode()).decode()}}


def test_traffic_adds_up_over_the_month_and_over_restarts():
    state = guard.count({}, 100, "2026-12")
    state = guard.count(state, 250, "2026-12")
    state = guard.count(state, 40, "2026-12")  # the counter began again: the machine was restarted
    assert state["sent"] == 290


def test_a_new_month_begins_at_nothing():
    state = guard.count({"month": "2026-12", "seen": 500, "sent": 900}, 700, "2027-01")
    assert (state["month"], state["sent"]) == ("2027-01", 200)


def test_the_first_gigabyte_is_free_and_the_rest_is_not():
    assert guard.traffic_inr(GIB) == 0
    assert round(guard.traffic_inr(1.5 * GIB), 2) == round(0.5 * guard.INR_PER_GIB, 2)


def test_googles_months_begin_in_california():
    assert guard.month_of(datetime(2027, 1, 1, 6, 59, tzinfo=timezone.utc)) == "2026-12"
    for start in ("2027-01-01T08:00:00+00:00", "2027-06-01T07:00:00+00:00"):  # as Google gives them, winter and summer
        assert guard.month_of(datetime.fromisoformat(start)) == start[:7]


def test_a_budget_that_is_reached_is_a_reason_to_stop():
    assert guard.reached([message(4.99)], DEC) is None
    assert "5.0" in guard.reached([message(1), message(5.0)], DEC)


def test_last_months_budget_is_not():
    assert guard.reached([message(9, start="2026-11-01T07:00:00Z")], DEC) is None


def test_a_message_nobody_can_read_is_passed_over():
    assert guard.reached([{"ackId": "a", "message": {"data": "!!"}}, {"ackId": "b", "message": {}}, message(6)], DEC)
