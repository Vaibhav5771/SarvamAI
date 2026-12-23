"""embeddinggemma-2, via the OpenAI-compatible endpoint — the native
sarvamai SDK has no embeddings client. Batched ~50 pages per request;
prefixes are required (not added by the API)."""

from openai import OpenAI

import config

BATCH_SIZE = 50

_client: OpenAI | None = None


def _get_client() -> OpenAI:
    global _client
    if _client is None:
        _client = OpenAI(api_key=config.SARVAM_API_KEY, base_url="https://api.sarvam.ai/v2")
    return _client


def embed_texts(prefixed_texts: list[str]) -> tuple[list[list[float]], int]:
    """Embeds already-prefixed strings, batched. Returns (vectors, total input tokens)."""
    vectors: list[list[float]] = []
    total_tokens = 0
    client = _get_client()
    for i in range(0, len(prefixed_texts), BATCH_SIZE):
        batch = prefixed_texts[i : i + BATCH_SIZE]
        response = client.embeddings.create(model="embeddinggemma-2", input=batch)
        vectors.extend(item.embedding for item in response.data)
        total_tokens += response.usage.prompt_tokens
    return vectors, total_tokens


def embed_pages(book_title: str, page_texts: list[str]) -> tuple[list[list[float]], int]:
    prefixed = [f"title: {book_title} | text: {text}" for text in page_texts]
    return embed_texts(prefixed)


def embed_query(query: str) -> tuple[list[float], int]:
    vectors, tokens = embed_texts([f"task: search result | query: {query}"])
    return vectors[0], tokens
