"""Fetch a Project Gutenberg plain-text ebook and strip its boilerplate.

Not Gutendex — unreachable from this machine (HTTP 000) while gutenberg.org
is fine. Direct text download instead.
"""

import re

import httpx

_START_RE = re.compile(r"\*\*\* START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*")
_END_RE = re.compile(r"\*\*\* END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*")


def fetch_gutenberg_text(gutenberg_id: int | str) -> str:
    url = f"https://www.gutenberg.org/cache/epub/{gutenberg_id}/pg{gutenberg_id}.txt"
    resp = httpx.get(url, timeout=30, follow_redirects=True)
    resp.raise_for_status()
    return resp.text


def strip_boilerplate(raw_text: str) -> str:
    start = _START_RE.search(raw_text)
    end = _END_RE.search(raw_text)
    if not start or not end:
        raise ValueError("Gutenberg START/END markers not found")
    return raw_text[start.end():end.start()].strip()
