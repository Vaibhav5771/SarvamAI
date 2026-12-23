import json

import pytest

import answer


class _Details:
    def __init__(self, cached_tokens):
        self.cached_tokens = cached_tokens


class _Usage:
    def __init__(self, prompt_tokens, completion_tokens, cached_tokens=0):
        self.prompt_tokens = prompt_tokens
        self.completion_tokens = completion_tokens
        self.prompt_tokens_details = _Details(cached_tokens)


class _Message:
    def __init__(self, content, reasoning_content=None):
        self.content = content
        self.reasoning_content = reasoning_content


class _Choice:
    def __init__(self, message, finish_reason="stop"):
        self.message = message
        self.finish_reason = finish_reason


class _Response:
    def __init__(self, content, usage, finish_reason="stop"):
        self.choices = [_Choice(_Message(content), finish_reason)]
        self.usage = usage


class _FakeCompletions:
    def __init__(self, response):
        self.response = response
        self.calls = []

    def completions(self, **kwargs):
        self.calls.append(kwargs)
        return self.response


class _FakeClient:
    def __init__(self, response):
        self.chat = _FakeCompletions(response)


def test_generate_answer_parses_structured_json(monkeypatch):
    body = json.dumps({"answer": "Virtue is living in accord with nature.", "quotes": ["Live in accord with nature."], "reading": True})
    fake = _FakeClient(_Response(body, _Usage(100, 20, cached_tokens=0)))
    monkeypatch.setattr(answer, "_get_client", lambda: fake)

    got = answer.generate_answer("Meditations", [{"page_no": 1, "source_page": "1", "text": "Live in accord with nature."}], "What is virtue?")
    usage = got.usage

    assert got.answer == "Virtue is living in accord with nature."
    assert got.quotes == ["Live in accord with nature."]
    assert got.reading is True
    assert usage.input_tokens == 100
    assert usage.output_tokens == 20
    assert usage.cached_input_tokens == 0


def test_generate_answer_reports_cached_tokens(monkeypatch):
    body = json.dumps({"answer": "a", "quotes": ["b"]})
    fake = _FakeClient(_Response(body, _Usage(100, 20, cached_tokens=80)))
    monkeypatch.setattr(answer, "_get_client", lambda: fake)

    usage = answer.generate_answer("T", [{"page_no": 1, "source_page": "1", "text": "b"}], "q").usage

    assert usage.cached_input_tokens == 80


def test_generate_answer_raises_on_empty_content(monkeypatch):
    fake = _FakeClient(_Response(None, _Usage(100, 0), finish_reason="length"))
    monkeypatch.setattr(answer, "_get_client", lambda: fake)

    with pytest.raises(RuntimeError, match="no content"):
        answer.generate_answer("T", [{"page_no": 1, "source_page": "1", "text": "x"}], "q")


def test_system_prompt_is_stable_and_chunks_are_last(monkeypatch):
    body = json.dumps({"answer": "a", "quotes": ["b"]})
    fake = _FakeClient(_Response(body, _Usage(10, 5)))
    monkeypatch.setattr(answer, "_get_client", lambda: fake)

    answer.generate_answer("Meditations", [{"page_no": 1, "source_page": "1", "text": "excerpt text"}], "What is virtue?")

    call = fake.chat.calls[0]
    messages = call["messages"]
    assert messages[0]["role"] == "system"
    assert "Meditations" in messages[0]["content"]
    assert "What is virtue?" not in messages[0]["content"]
    assert messages[-1]["role"] == "user"
    assert "excerpt text" in messages[-1]["content"]
    assert "What is virtue?" in messages[-1]["content"]
    assert call["reasoning_effort"] is None


def test_generate_answer_recovers_from_degenerate_whitespace_json(monkeypatch):
    # Verified live: the model occasionally trails off into a long run of
    # whitespace after a field, which breaks strict JSON parsing even
    # though the fields it already emitted are intact.
    body = '{"answer": "The mitochondria is the powerhouse of the cell." \n\n  \n  \n  \n  '
    fake = _FakeClient(_Response(body, _Usage(100, 20)))
    monkeypatch.setattr(answer, "_get_client", lambda: fake)

    with pytest.raises(RuntimeError, match="could not parse"):
        answer.generate_answer("T", [{"page_no": 1, "source_page": "1", "text": "x"}], "q")


def test_parse_answer_json_regex_fallback_recovers_both_fields():
    body = (
        '{"answer": "The mitochondria is the powerhouse of the cell.", '
        '"cited_sentence": "The mitochondria is the powerhouse of the cell."'
        "   \n\n  \n  \n  "  # truncated before the closing brace
    )
    parsed = answer._parse_answer_json(body)
    assert parsed["answer"] == "The mitochondria is the powerhouse of the cell."
    assert parsed["quotes"] == ["The mitochondria is the powerhouse of the cell."]


def test_parse_answer_json_regex_fallback_recovers_a_quotes_array():
    body = '{"answer": "A.", "quotes": ["One.", "Two."], "reading": false   \n\n  \n  '
    parsed = answer._parse_answer_json(body)
    assert parsed["quotes"] == ["One.", "Two."]


def test_the_system_prompt_carries_persona_and_the_chosen_mode(monkeypatch):
    body = json.dumps({"answer": "a", "quotes": ["b"], "reading": False})
    fake = _FakeClient(_Response(body, _Usage(10, 5)))
    monkeypatch.setattr(answer, "_get_client", lambda: fake)
    excerpts = [{"page_no": 1, "source_page": "1", "text": "b"}]

    answer.generate_answer("Meditations", excerpts, "q", mode="argue")
    answer.generate_answer("Some Upload", excerpts, "q", mode="nonsense")

    first, second = (c["messages"][0]["content"] for c in fake.chat.calls)
    assert "Marcus Aurelius" in first and "Politely disagree" in first
    assert "the book itself" in second and "what you meant" in second  # neutral card, default mode


def test_resolve_citations_locates_across_a_line_wrap_and_curly_quotes():
    page = "He said that we should fear\nnever beginning to live. Also \u201cbe calm\u201d now."
    excerpts = [{"page_no": 4, "source_page": "4", "text": page}]

    cites = answer.resolve_citations(excerpts, ["we should fear never beginning to live.", 'Also "be calm" now.'])

    assert [c["page_no"] for c in cites] == [4, 4]
    for c in cites:
        assert page[c["start"]:c["end"]] == c["text"]


def test_resolve_citations_keeps_a_paraphrase_as_text_only_and_never_lights_it():
    excerpts = [{"page_no": 1, "source_page": "1", "text": "Real sentence here."}]

    cites = answer.resolve_citations(excerpts, ["A paraphrase of something."])

    assert cites == [{"page_no": None, "text": "A paraphrase of something.", "start": None, "end": None}]


def test_resolve_citations_merges_overlaps_caps_at_three_and_keeps_reply_order():
    page = "Alpha one. Beta two. Gamma three. Delta four. Epsilon five."
    excerpts = [{"page_no": 2, "source_page": "2", "text": page}]

    cites = answer.resolve_citations(
        excerpts, ["Delta four.", "Alpha one. Beta two.", "Beta two.", "Gamma three.", "Epsilon five."]
    )

    assert len(cites) == 3
    assert cites[0]["text"] == "Delta four."          # first in the reply
    assert cites[1]["text"] == "Alpha one. Beta two."  # absorbed "Beta two."
    assert cites[2]["text"] == "Gamma three."
