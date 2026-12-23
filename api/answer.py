"""sarvam-105b-conversations: stable prefix first (system/book identity),
chunks + question last, so a repeat question about the same book can hit
the cached-input rate on the stable part. reasoning_effort=None avoids the
content=None bug and is cheaper (no reasoning tokens billed)."""

import json
import re

from sarvamai import SarvamAI

import config

_client: SarvamAI | None = None


def _get_client() -> SarvamAI:
    global _client
    if _client is None:
        _client = SarvamAI(api_subscription_key=config.SARVAM_API_KEY)
    return _client


ANSWER_SCHEMA = {
    "type": "json_schema",
    "json_schema": {
        "name": "book_answer",
        "schema": {
            "type": "object",
            "properties": {
                "answer": {"type": "string"},
                "cited_sentence": {
                    "type": "string",
                    "description": (
                        "An exact, verbatim sentence copied from the excerpts "
                        "that supports the answer."
                    ),
                },
            },
            "required": ["answer", "cited_sentence"],
            "additionalProperties": False,
        },
        "strict": True,
    },
}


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


def generate_answer(
    book_title: str, excerpts: list[dict], question: str
) -> tuple[str, str, ChatUsage]:
    excerpts_block = "\n\n".join(f"[page {e['page_no']}] {e['text']}" for e in excerpts)

    response = _get_client().chat.completions(
        model="sarvam-105b-conversations",
        reasoning_effort=None,
        max_tokens=500,
        messages=[
            {
                "role": "system",
                # Stable across every question for this book: the cacheable prefix.
                "content": (
                    f"You answer questions about the book '{book_title}' using only "
                    "the excerpts the user provides. Never use outside knowledge. "
                    "Put the verbatim sentence that supports your answer in "
                    "cited_sentence ONLY. The answer field must not contain any "
                    "quotation marks or quoted text of its own — state the answer "
                    "plainly, without repeating or justifying it with a quote."
                ),
            },
            {
                "role": "user",
                # Dynamic tail: changes every call, so it goes last.
                "content": f"Excerpts:\n{excerpts_block}\n\nQuestion: {question}",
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

    return parsed["answer"], parsed["cited_sentence"], usage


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
    if answer_match and cited_match:
        return {"answer": answer_match.group(1), "cited_sentence": cited_match.group(1)}

    raise RuntimeError(f"could not parse chat response as JSON: {content[:200]!r}")


def find_citation_page(excerpts: list[dict], cited_sentence: str) -> dict:
    """Which excerpt the quoted sentence actually came from. Falls back to
    the top excerpt's own first sentence if the model paraphrased instead
    of quoting -- the cited sentence must genuinely be on the page."""
    for excerpt in excerpts:
        if cited_sentence and cited_sentence in excerpt["text"]:
            return {
                "page_no": excerpt["page_no"],
                "source_page": excerpt["source_page"],
                "text": cited_sentence,
            }

    top = excerpts[0]
    return {
        "page_no": top["page_no"],
        "source_page": top["source_page"],
        "text": _first_sentence(top["text"]),
    }


def _first_sentence(text: str) -> str:
    match = re.search(r"[.!?](?:\s|$)", text)
    return text[: match.end()].strip() if match else text
