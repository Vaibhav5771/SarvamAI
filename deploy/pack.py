"""Packs this computer's books, saved sound and keys for the server.

    api/.venv/Scripts/python.exe deploy/pack.py https://the-web-app.vercel.app OUT.tgz

The file holds secret keys: keep it out of the repository, and delete it once it is sent.
"""

import io
import sqlite3
import sys
import tarfile
import tempfile
from pathlib import Path

from dotenv import dotenv_values

API = Path(__file__).resolve().parent.parent / "api"
THERE = "/srv/smriti/api/data"  # as in setup.sh


def pack(api: Path, origin: str, out: Path) -> int:
    """-> how many sounds went along. The database here is only read, also while the API runs."""
    with tempfile.TemporaryDirectory() as tmp, tarfile.open(out, "w:gz") as tar:
        copy = sqlite3.connect(Path(tmp) / "app.db")
        here = sqlite3.connect(f"{(api / 'data/app.db').as_uri()}?mode=ro", uri=True)
        here.backup(copy)
        here.close()
        # Sounds are kept by their full path. One not found there would be made, and paid for, again.
        copy.execute("UPDATE audio SET path = ? || hash || '.wav'", (f"{THERE}/audio/",))
        copy.commit()
        known = [h for (h,) in copy.execute("SELECT hash FROM audio")]
        copy.close()
        tar.add(Path(tmp) / "app.db", "data/app.db")
        sounds = [f for f in (api / "data/audio" / f"{h}.wav" for h in known) if f.exists()]
        for f in sounds:
            tar.add(f, f"data/audio/{f.name}")
        env = {**dotenv_values(api / ".env"), "DATABASE_PATH": f"{THERE}/app.db", "WEB_ORIGIN": origin.rstrip("/")}
        lines = "".join(f"{k}={v}\n" for k, v in env.items()).encode()
        info = tarfile.TarInfo(".env")
        info.size, info.mode = len(lines), 0o600
        tar.addfile(info, io.BytesIO(lines))
    return len(sounds)


if __name__ == "__main__":
    if len(sys.argv) != 3 or not sys.argv[1].startswith("https://"):
        sys.exit(__doc__)
    print(pack(API, sys.argv[1], Path(sys.argv[2])), "sounds packed")
