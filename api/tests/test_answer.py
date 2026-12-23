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
    body = json.dumps({"answer": "Virtue is living in accord with nature.", "cited_sentence": "Live in accord with nature."})
    fake = _FakeClient(_Response(body, _Usage(100, 20, cached_tokens=0)))
    monkeypatch.setattr(answer, "_get_client", lambda: fake)

    text, cited, usage = answer.generate_answer("Meditations", [{"page_no": 1, "source_page": "1", "text": "Live in accord with nature."}], "What is virtue?")

    assert text == "Virtue is living in accord with nature."
    assert cited == "Live in accord with nature."
    assert usage.input_tokens == 100
    assert usage.output_tokens == 20
    assert usage.cached_input_tokens == 0


def test_generate_answer_reports_cached_tokens(monkeypatch):
    body = json.dumps({"answer": "a", "cited_sentence": "b"})
    fake = _FakeClient(_Response(body, _Usage(100, 20, cached_tokens=80)))
    monkeypatch.setattr(answer, "_get_client", lambda: fake)

    _, _, usage = answer.generate_answer("T", [{"page_no": 1, "source_page": "1", "text": "b"}], "q")

    assert usage.cached_input_tokens == 80


def test_generate_answer_raises_on_empty_content(monkeypatch):
    fake = _FakeClient(_Response(None, _Usage(100, 0), finish_reason="length"))
    monkeypatch.setattr(answer, "_get_client", lambda: fake)

    with pytest.raises(RuntimeError, match="no content"):
        answer.generate_answer("T", [{"page_no": 1, "source_page": "1", "text": "x"}], "q")


def test_system_prompt_is_stable_and_chunks_are_last(monkeypatch):
    body = json.dumps({"answer": "a", "cited_sentence": "b"})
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


def test_find_citation_page_matches_the_right_excerpt():
    excerpts = [
        {"page_no": 1, "source_page": "1", "text": "Alpha sentence here."},
        {"page_no": 2, "source_page": "2", "text": "Beta sentence lives here."},
    ]
    result = answer.find_citation_page(excerpts, "Beta sentence lives here.")
    assert result["page_no"] == 2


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
    assert parsed["cited_sentence"] == "The mitochondria is the powerhouse of the cell."


def test_find_citation_page_falls_back_when_quote_not_found():
    excerpts = [{"page_no": 1, "source_page": "1", "text": "First sentence. Second sentence."}]
    result = answer.find_citation_page(excerpts, "a paraphrase that is not a real quote")
    assert result["page_no"] == 1
    assert result["text"] == "First sentence."
    assert result["text"] in excerpts[0]["text"]
