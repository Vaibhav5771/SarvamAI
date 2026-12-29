"""The library's own books beyond the first four: which of the hall's titles have a free text, from
library_books.json (made by tools/library-books/make.py), and which have been read out whole by LibriVox's
volunteers, from recordings.json (made by tools/library-books/recordings.py)."""

import json
from pathlib import Path

_HERE = Path(__file__).parent
_books = json.loads((_HERE / "library_books.json").read_text(encoding="utf-8")) if (_HERE / "library_books.json").exists() else []

# title -> {title, gutenberg: [numbers], author, edition, starts: the first words of the book itself}
LIBRARY: dict[str, dict] = {b["title"]: b for b in _books}

# title -> [[name of the part, seconds, address], ...]
RECORDINGS: dict[str, list[list]] = json.loads((_HERE / "recordings.json").read_text(encoding="utf-8")) if (_HERE / "recordings.json").exists() else {}
