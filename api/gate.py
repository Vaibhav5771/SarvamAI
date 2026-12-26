"""B1: retrieve -> prism noul check -> refuse without calling chat or TTS.

The gate is a cost feature as much as a trust feature: ~0.006 paise spent
to avoid ~1.30 rupees of chat + TTS on a question the book cannot answer.
"""


from sarvam import get_client as _get_client

# Not calibrated against real Hindi/Marathi replies (that's P7's turn-back
# scoring, which the plan explicitly calls out as needing a lower, tuned
# threshold for Indic languages). This gate judges whether retrieved
# excerpts contain an answer at all — 0.5 is a reasonable starting point,
# not a tuned number.
GATE_THRESHOLD = 0.5

# Measured on 27 Dec with ten questions about a passage and eight others, in three
# languages: 0.44 and over against 0.17 and under.
PASSAGE_THRESHOLD = 0.3
ABOUT_PASSAGE = (
    "A listener stopped an audiobook in the middle of this passage to ask this. Do they ask about "
    "the passage: what it means, why it says so, a word, person or event in it, or an example of its idea?"
)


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


def is_about_passage(question: str, passage: str) -> tuple[bool, int]:
    """For "what does he mean by that?", which no excerpt can be said to answer."""
    response = _get_client().decisions.create(
        model="sarvam-prism",
        state={"question": question, "passage": passage},
        questions={"about": {"type": "noul", "instructions": ABOUT_PASSAGE}},
    )
    return response.answers["about"].noul >= PASSAGE_THRESHOLD, response.usage.input_tokens


def is_grounded(probability: float) -> bool:
    return probability >= GATE_THRESHOLD
