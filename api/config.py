"""Environment-driven config. No literals — see .env.example for the shape."""

import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

SARVAM_API_KEY = os.environ.get("SARVAM_API_KEY", "")
CLERK_SECRET_KEY = os.environ.get("CLERK_SECRET_KEY", "")
DATABASE_PATH = os.environ.get("DATABASE_PATH", str(Path(__file__).resolve().parent / "data" / "app.db"))

# "sarvam" | "device" — device (browser speechSynthesis / no-op STT) is the
# dev default so iterating on the voice loop doesn't spend the ₹100 credit.
TTS_ENGINE = os.environ.get("TTS_ENGINE", "device")
STT_ENGINE = os.environ.get("STT_ENGINE", "device")

# How much new audiobook narration may be made in a day, by all listeners together:
# 10,000 characters are about 11 minutes and ₹28. What was made before always plays.
NARRATION_DAILY_CHARS = int(os.environ.get("NARRATION_DAILY_CHARS", "10000"))

# Pages of scanned PDFs that Sarvam may read in a day, for all readers together: about ₹0.44 each.
SCAN_DAILY_PAGES = int(os.environ.get("SCAN_DAILY_PAGES", "50"))

# What Sarvam may cost in a day, in rupees, for all readers together and everything together: by our own
# ledger (cost.py), so an estimate. After that, reading goes on and what was made before still plays.
DAILY_SPEND_INR = float(os.environ.get("DAILY_SPEND_INR", "50"))

WEB_ORIGIN = os.environ.get("WEB_ORIGIN", "http://localhost:3000")

# Off in tests (see tests/conftest.py) — seeding hits the real Gutenberg
# network on an empty books table, which a test suite shouldn't depend on.
SEED_ON_BOOT = os.environ.get("SEED_ON_BOOT", "true").lower() == "true"
