import re

_SENTENCE_END = re.compile(r"[.!?।](?:\s|$)")


def truncate_at_sentence(text: str, max_chars: int = 250) -> str:
    """Cost *and* UX: nobody wants a paragraph read at them. Cuts at the last
    sentence boundary within budget; falls back to a hard cut with an
    ellipsis if there's no boundary to cut at."""
    if len(text) <= max_chars:
        return text

    window = text[:max_chars]
    last_end = None
    for match in _SENTENCE_END.finditer(window):
        last_end = match
    if last_end:
        return window[: last_end.start() + 1].strip()

    return window.strip() + "…"


# Gutenberg pages keep their hard line wraps, and models normalise quotation
# marks and dashes, so a quote is matched with these tolerated and nothing else.
_EQUIV = {
    "'": "['‘’]",
    "‘": "['‘’]",
    "’": "['‘’]",
    '"': '["“”]',
    "“": '["“”]',
    "”": '["“”]',
    "-": "[-–—]",
    "–": "[-–—]",
    "—": "[-–—]",
}
MAX_QUOTE_CHARS = 300


def quote_pattern(quote: str) -> re.Pattern:
    out: list[str] = []
    prev_ws = False
    for ch in quote.strip():
        if ch.isspace():
            if not prev_ws:
                out.append(r"\s+")
            prev_ws = True
            continue
        prev_ws = False
        out.append(_EQUIV.get(ch, re.escape(ch)))
    return re.compile("".join(out))


def locate_quote(page_text: str, quote: str) -> tuple[int, int] | None:
    """Exact [start, end) offsets of `quote` inside the raw page text, or None.
    A match longer than MAX_QUOTE_CHARS is trimmed back to its first sentence."""
    if not quote or not quote.strip():
        return None
    match = quote_pattern(quote).search(page_text)
    if not match:
        return None
    start, end = match.span()
    if end - start > MAX_QUOTE_CHARS:
        first = _SENTENCE_END.search(page_text, start, end)
        end = first.start() + 1 if first else start + MAX_QUOTE_CHARS
    return start, end


def merge_overlaps(spans: list[tuple[int, int, int]]) -> list[tuple[int, int, int]]:
    """(page_no, start, end) spans: overlapping ones on the same page become one."""
    merged: list[tuple[int, int, int]] = []
    for page_no, start, end in sorted(spans):
        if merged and merged[-1][0] == page_no and start < merged[-1][2]:
            merged[-1] = (page_no, merged[-1][1], max(end, merged[-1][2]))
        else:
            merged.append((page_no, start, end))
    return merged
