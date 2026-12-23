import embed


class _FakeItem:
    def __init__(self, embedding):
        self.embedding = embedding


class _FakeUsage:
    def __init__(self, prompt_tokens):
        self.prompt_tokens = prompt_tokens


class _FakeResponse:
    def __init__(self, n, tokens_per_call):
        self.data = [_FakeItem([0.1] * 768) for _ in range(n)]
        self.usage = _FakeUsage(tokens_per_call)


class _FakeEmbeddings:
    def __init__(self):
        self.calls: list[list[str]] = []

    def create(self, *, model, input):
        self.calls.append(input)
        return _FakeResponse(len(input), tokens_per_call=len(input) * 5)


class _FakeClient:
    def __init__(self):
        self.embeddings = _FakeEmbeddings()


def test_embed_texts_batches_at_50(monkeypatch):
    fake = _FakeClient()
    monkeypatch.setattr(embed, "_get_client", lambda: fake)

    texts = [f"text {i}" for i in range(120)]
    vectors, tokens = embed.embed_texts(texts)

    assert len(vectors) == 120
    assert [len(c) for c in fake.embeddings.calls] == [50, 50, 20]
    assert tokens == 120 * 5


def test_embed_pages_applies_title_prefix(monkeypatch):
    fake = _FakeClient()
    monkeypatch.setattr(embed, "_get_client", lambda: fake)

    embed.embed_pages("Meditations", ["p1", "p2"])

    assert fake.embeddings.calls[0] == [
        "title: Meditations | text: p1",
        "title: Meditations | text: p2",
    ]


def test_embed_query_applies_search_prefix(monkeypatch):
    fake = _FakeClient()
    monkeypatch.setattr(embed, "_get_client", lambda: fake)

    vector, tokens = embed.embed_query("what is virtue?")

    assert fake.embeddings.calls[0] == ["task: search result | query: what is virtue?"]
    assert len(vector) == 768
