import gate


class _FakeAnswer:
    def __init__(self, noul):
        self.noul = noul


class _FakeUsage:
    def __init__(self, input_tokens):
        self.input_tokens = input_tokens


class _FakeResponse:
    def __init__(self, noul, input_tokens):
        self.answers = {"has_answer": _FakeAnswer(noul)}
        self.usage = _FakeUsage(input_tokens)


class _FakeDecisions:
    def __init__(self, noul):
        self.noul = noul
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return _FakeResponse(self.noul, input_tokens=42)


class _FakeClient:
    def __init__(self, noul):
        self.decisions = _FakeDecisions(noul)


def test_check_groundedness_returns_probability_and_tokens(monkeypatch):
    fake = _FakeClient(noul=0.87)
    monkeypatch.setattr(gate, "_get_client", lambda: fake)

    prob, tokens = gate.check_groundedness("What is virtue?", ["excerpt one", "excerpt two"])

    assert prob == 0.87
    assert tokens == 42


def test_check_groundedness_puts_question_and_excerpts_in_state_not_instructions(monkeypatch):
    fake = _FakeClient(noul=0.1)
    monkeypatch.setattr(gate, "_get_client", lambda: fake)

    gate.check_groundedness("What is virtue?", ["excerpt one"])

    call = fake.decisions.calls[0]
    assert call["model"] == "sarvam-prism"
    assert "What is virtue?" in str(call["state"])
    assert "excerpt one" in str(call["state"])
    instructions = str(call["questions"]["has_answer"]["instructions"])
    assert "What is virtue?" not in instructions
    assert "excerpt one" not in instructions


def test_is_grounded_thresholds_on_probability():
    assert gate.is_grounded(0.51) is True
    assert gate.is_grounded(0.49) is False
    assert gate.is_grounded(gate.GATE_THRESHOLD) is True
