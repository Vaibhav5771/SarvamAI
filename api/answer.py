"""sarvam-105b-conversations: stable prefix first (system/book identity),
chunks + question last, so a repeat question about the same book can hit
the cached-input rate on the stable part. reasoning_effort=None avoids the
content=None bug and is cheaper (no reasoning tokens billed)."""

import json
import re
from typing import NamedTuple

from languages import LANGUAGES
from personas import persona_block
from sarvam import get_client as _get_client
from textutil import locate_quote, merge_overlaps

ANSWER_SCHEMA = {
    "type": "json_schema",
    "json_schema": {
        "name": "book_answer",
        "schema": {
            "type": "object",
            "properties": {
                "answer": {"type": "string"},
                "quotes": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": 3,
                    "items": {"type": "string"},
                    "description": (
                        "One to three exact, verbatim sentences copied from the "
                        "excerpts that the answer rests on."
                    ),
                },
                "reading": {
                    "type": "boolean",
                    "description": (
                        "True when the answer says anything the excerpts do not "
                        "literally state (an interpretation)."
                    ),
                },
                "turn_back": {
                    "type": "string",
                    "description": (
                        "One question that makes the reader apply the answer's idea "
                        "to a situation in their own life."
                    ),
                },
            },
            "required": ["answer", "quotes", "reading", "turn_back"],
            "additionalProperties": False,
        },
        "strict": True,
    },
}

MODES = ("why", "meant", "argue")
DEFAULT_MODE = "meant"
MODE_LINES = {
    "why": (
        "Say why the author wrote what is on these pages, as far as the pages "
        "themselves show it."
    ),
    "meant": "Say in plain words what the author means by the passage the reader is on.",
    "argue": (
        "Politely disagree with, or test, the reader's view using the author's words "
        "from the pages. Never invent an objection the pages do not support."
    ),
}


def normalize_mode(mode: object) -> str:
    return mode if isinstance(mode, str) and mode in MODES else DEFAULT_MODE


WHOLE_BOOK_LINE = (
    "This question is about the book as a whole, and these are only some of its pages. "
    "Answer from them alone. If asked for a quote, choose the most striking sentence by the "
    "author here, put it in quotes, and say in the answer what it means. Never say that a line is "
    "famous or the best known: the pages can't show that. Skip contents lists, translator's "
    "notes and introductions when the author's own words are there."
)

LANGUAGE_NAMES = {code: language.name for code, language in LANGUAGES.items()}


class ChatUsage:
    def __init__(self, input_tokens: int, cached_input_tokens: int, output_tokens: int):
        self.input_tokens = input_tokens
        self.cached_input_tokens = cached_input_tokens
        self.output_tokens = output_tokens


class AnswerParseError(RuntimeError):
    """The call succeeded and billed real tokens, but the response couldn't
    be used — carries usage so the caller can still log the real cost
    instead of silently undercounting a failed attempt."""

    def __init__(self, message: str, usage: ChatUsage):
        super().__init__(message)
        self.usage = usage


class GeneratedAnswer(NamedTuple):
    answer: str
    quotes: list[str]
    turn_back: str
    reading: bool
    usage: ChatUsage


def generate_answer(
    book_title: str,
    excerpts: list[dict],
    question: str,
    *,
    lang: str = "en-IN",
    mode: str = DEFAULT_MODE,
    earlier: tuple[str, str] | None = None,
    whole: bool = False,
    author: str | None = None,
) -> GeneratedAnswer:
    """`author` is given for a reader's own book only. `earlier` is the last question and answer, given when this one leans on it."""
    before = (
        f"Earlier in this conversation\nReader: {earlier[0]}\nYou: {earlier[1]}\n"
        "Now go further than that: never say the same thing again.\n\n"
        if earlier
        else ""
    )
    excerpts_block = "\n\n".join(f"[page {e['page_no']}] {e['text']}" for e in excerpts)
    mode = normalize_mode(mode)

    response = _get_client().chat.completions(
        model="sarvam-105b-conversations",
        reasoning_effort=None,
        max_tokens=800,
        temperature=0,  # steadier repeats, so the TTS cache hits more often
        messages=[
            {
                "role": "system",
                # Stable across questions for this book and mode: the cacheable prefix.
                "content": (
                    f"You answer questions about the book '{book_title}' using only "
                    "the excerpts the user provides. Never use outside knowledge. "
                    f"{persona_block(book_title, author)} {MODE_LINES[mode]} "
                    "Put the verbatim sentences "
                    "that support your answer in quotes ONLY (one to three). The "
                    "answer field must never contain quotation marks, and must not "
                    "repeat or copy any quoted sentence: say it in your own words. "
                    "reading defaults to false. Set it to true ONLY if the answer "
                    "claims something about the author's motives, feelings or "
                    "circumstances that the excerpts do not say (for example, "
                    "\"Thoreau wrote this because he was lonely\" when no excerpt "
                    "says so). "
                    "Explaining or restating what the excerpts say is NOT reading. "
                    "Never mention the reading field in the answer."
                ),
            },
            {
                "role": "user",
                # Dynamic tail: changes every call, so it goes last.
                "content": f"Excerpts:\n{excerpts_block}\n\n{before}Question: {question}\n\n"
                    f"{WHOLE_BOOK_LINE + chr(10) * 2 if whole else ''}"
                    f"Write the answer field in {LANGUAGE_NAMES.get(lang, 'English')}, in its "
                    "native script, in two or three short sentences, under 220 characters in "
                    "all. It is spoken aloud, so say the author's words in your own words and "
                    "in that language: no quotation marks, no quoted sentence. The quotes field is the opposite: copy every quote exactly as "
                    "it appears in the excerpts, untranslated. In turn_back, in the same language "
                    "and under 120 characters, ask the reader one question that makes them "
                    "apply this idea: name a recent or coming situation from everyday life and ask "
                    "what they would do there. Not a yes or no, recall or quiz question.",
            },
        ],
        response_format=ANSWER_SCHEMA,
    )

    message = response.choices[0].message
    content = message.content
    details = response.usage.prompt_tokens_details
    usage = ChatUsage(
        input_tokens=response.usage.prompt_tokens,
        cached_input_tokens=details.cached_tokens if details else 0,
        output_tokens=response.usage.completion_tokens,
    )

    if not content:
        # content=None gotcha: reasoning ate the budget despite reasoning_effort=None.
        raise AnswerParseError(
            f"chat returned no content (finish_reason={response.choices[0].finish_reason}, "
            f"reasoning_content={getattr(message, 'reasoning_content', None)!r})",
            usage,
        )

    try:
        parsed = _parse_answer_json(content)
    except RuntimeError as exc:
        raise AnswerParseError(str(exc), usage) from exc

    return GeneratedAnswer(
        answer=parsed["answer"],
        quotes=_quotes_of(parsed),
        turn_back=parsed.get("turn_back", ""),
        reading=bool(parsed.get("reading", False)),
        usage=usage,
    )


def _quotes_of(parsed: dict) -> list[str]:
    raw = parsed.get("quotes")
    if raw is None and parsed.get("cited_sentence"):  # the pre 0003 field name
        raw = [parsed["cited_sentence"]]
    if isinstance(raw, str):
        raw = [raw]
    return [q for q in (raw or []) if isinstance(q, str) and q.strip()][:3]


_FIELD_RE = re.compile(r'"{field}"\s*:\s*"((?:[^"\\]|\\.)*)"')


def _parse_answer_json(content: str) -> dict:
    """The model occasionally degenerates into a long run of whitespace
    after a field (verified live), breaking strict JSON parsing even
    though the fields it already emitted are intact. Try the straight
    parse, then a whitespace-collapsed retry, then pull the fields out
    with regex rather than fail the whole turn over formatting noise."""
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        pass

    collapsed = re.sub(r"\s+", " ", content).strip()
    try:
        return json.loads(collapsed)
    except json.JSONDecodeError:
        pass

    answer_match = re.search(_FIELD_RE.pattern.format(field="answer"), content)
    cited_match = re.search(_FIELD_RE.pattern.format(field="cited_sentence"), content)
    quotes_match = re.search(r'"quotes"\s*:\s*\[((?:[^\]"\\]|"(?:[^"\\]|\\.)*")*)\]', content)
    if answer_match and (cited_match or quotes_match):
        turn_back = re.search(_FIELD_RE.pattern.format(field="turn_back"), content)
        quotes = (
            [json.loads(f'"{m}"') for m in re.findall(r'"((?:[^"\\]|\\.)*)"', quotes_match.group(1))]
            if quotes_match
            else [cited_match.group(1)]
        )
        return {
            "answer": answer_match.group(1),
            "quotes": quotes,
            "turn_back": turn_back.group(1) if turn_back else "",
        }

    raise RuntimeError(f"could not parse chat response as JSON: {content[:200]!r}")


def resolve_citations(excerpts: list[dict], quotes: list[str]) -> list[dict]:
    """Each quote becomes {page_no, text, start, end}. Offsets are exact into the
    raw page text; a quote that appears on no candidate page is kept with null
    page_no/start/end so the reader can show it as text. Overlaps are merged."""
    located: list[tuple[int, int, int]] = []
    order: list[int] = []  # the quote's index in the reply, per located span
    unlocated: list[str] = []
    for index, quote in enumerate(quotes):
        for excerpt in excerpts:
            span = locate_quote(excerpt["text"], quote)
            if span:
                located.append((excerpt["page_no"], span[0], span[1]))
                order.append(index)
                break
        else:
            unlocated.append(quote.strip())

    text_of = {e["page_no"]: e["text"] for e in excerpts}
    def first_quote(merged: tuple[int, int, int]) -> int:
        page_no, start, end = merged
        return min(
            i for (p, s, e), i in zip(located, order) if p == page_no and s < end and e > start
        )

    # Reply order, not page order: the author's argument reads in the order it was made.
    citations = [
        {"page_no": page_no, "text": text_of[page_no][start:end], "start": start, "end": end}
        for page_no, start, end in sorted(merge_overlaps(located), key=first_quote)
    ]
    citations += [{"page_no": None, "text": q, "start": None, "end": None} for q in unlocated]
    return citations[:3]
