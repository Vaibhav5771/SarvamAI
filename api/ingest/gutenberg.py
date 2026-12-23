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
    # Gutenberg serves \r\n line endings. A model asked to quote a sentence
    # verbatim normalizes whitespace in its output, so a stored \r\n makes
    # an otherwise-exact quote fail a substring check (found live: P5's
    # citation matching silently fell back to "first sentence of the page"
    # on every real answer, because the real quote never matched).
    return resp.text.replace("\r\n", "\n").replace("\r", "\n")


def strip_boilerplate(raw_text: str) -> str:
    start = _START_RE.search(raw_text)
    end = _END_RE.search(raw_text)
    if not start or not end:
        raise ValueError("Gutenberg START/END markers not found")
    return raw_text[start.end():end.start()].strip()
