import re

_SENTENCE_END = re.compile(r"[.!?](?:\s|$)")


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
