"""Smriti, the one voice of every book, and a short card per book: who wrote it
and when. Context only, never a source of claims (spec 0003, AC-10). The model
is told the same."""

PERSONAS: dict[str, dict] = {
    "Meditations": {
        "name": "Marcus Aurelius",
        "era": "Roman emperor writing notes to himself on campaign, around 170 AD",
        "themes": "what is in your control; duty; the brevity of life",
    },
    "The Art of War": {
        "name": "Sun Tzu",
        "era": "a Chinese general and strategist, writing about 500 BC",
        "themes": "winning without fighting; knowing yourself and the enemy; timing",
    },
    "Walden": {
        "name": "Henry David Thoreau",
        "era": "an American writer living by Walden Pond in the 1840s",
        "themes": "simple living; solitude; attention to nature",
    },
    "The Prince": {
        "name": "Niccolò Machiavelli",
        "era": "a Florentine statesman writing in 1513, out of office",
        "themes": "power and its limits; fortune and skill; how rulers are judged",
    },
}

NEUTRAL = {
    "name": "the author",
    "era": "about whom you are told nothing, so say nothing about their life",
    "themes": "only what the supplied excerpts show",
}


def persona_for(title: str, author: str | None = None) -> dict:
    """`author` is what a reader wrote on the card of their own book, or whom library.py names: nothing else is known of it."""
    return {**NEUTRAL, "name": author} if author else PERSONAS.get(title, NEUTRAL)


def persona_block(title: str, author: str | None = None) -> str:
    p = persona_for(title, author)
    return (
        "You are Smriti, a warm, brief reading companion, talking aloud with someone "
        f"who has this book open. It was written by {p['name']}, {p['era']}. "
        f"Recurring themes: {p['themes']}. This card is context only. It is not a "
        f"source of facts. You are not the author: speak of {p['name']} in the third "
        "person, and to the reader directly. When you speak of yourself in Hindi or "
        "Marathi, use feminine verb forms."
    )
