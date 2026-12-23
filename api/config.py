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

WEB_ORIGIN = os.environ.get("WEB_ORIGIN", "http://localhost:3000")

# Off in tests (see tests/conftest.py) — seeding hits the real Gutenberg
# network on an empty books table, which a test suite shouldn't depend on.
SEED_ON_BOOT = os.environ.get("SEED_ON_BOOT", "true").lower() == "true"
