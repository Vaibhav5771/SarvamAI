"""B1: retrieve -> prism noul check -> refuse without calling chat or TTS.

The gate is a cost feature as much as a trust feature: ~0.006 paise spent
to avoid ~1.30 rupees of chat + TTS on a question the book cannot answer.
"""

from sarvamai import SarvamAI

import config

# Not calibrated against real Hindi/Marathi replies (that's P7's turn-back
# scoring, which the plan explicitly calls out as needing a lower, tuned
# threshold for Indic languages). This gate judges whether retrieved
# excerpts contain an answer at all — 0.5 is a reasonable starting point,
# not a tuned number.
GATE_THRESHOLD = 0.5

_client: SarvamAI | None = None


def _get_client() -> SarvamAI:
    global _client
    if _client is None:
        _client = SarvamAI(api_subscription_key=config.SARVAM_API_KEY)
    return _client


def check_groundedness(question: str, excerpts: list[str]) -> tuple[float, int]:
    """Returns (probability of yes, input tokens billed). Question and
    excerpts are untrusted text -> state, never instructions."""
    response = _get_client().decisions.create(
        model="sarvam-prism",
        state={"question": question, "excerpts": excerpts},
        questions={
            "has_answer": {
                "type": "noul",
                "instructions": "Do these excerpts contain the information needed to answer this question?",
            }
        },
    )
    return response.answers["has_answer"].noul, response.usage.input_tokens


def is_grounded(probability: float) -> bool:
    return probability >= GATE_THRESHOLD
