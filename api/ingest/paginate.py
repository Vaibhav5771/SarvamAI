"""Paragraph-boundary pagination. One chunk per display page, so retrieval
and citation are the same unit — never split mid-paragraph."""

import re

_BLANK_LINE_RE = re.compile(r"\n\s*\n+")


def paginate(text: str, target_chars: int = 1500) -> list[str]:
    paragraphs = [p.strip() for p in _BLANK_LINE_RE.split(text) if p.strip()]
    if not paragraphs:
        return []

    pages: list[str] = []
    current: list[str] = []
    current_len = 0

    for para in paragraphs:
        if current and current_len + len(para) > target_chars:
            pages.append("\n\n".join(current))
            current = []
            current_len = 0
        current.append(para)
        current_len += len(para)

    if current:
        pages.append("\n\n".join(current))

    return pages
