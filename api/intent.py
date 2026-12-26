"""What kind of remark was that? In a hands-free call nobody presses a button
to say "this is my answer" or "this is a new question", so Prism tells them
apart. One request, both questions, state billed once."""

from typing import NamedTuple


from sarvam import get_client as _get_client

# Anything less sure than this is taken as a question: the gate behind it can
# still refuse, while a remark wrongly put aside is lost.
SURE = 0.6
LEANS = 0.5
# Measured on 27 Dec: whole-book questions scored 0.92 and up, one-topic ones 0.55
# and under, broken speech up to 0.78. Broken speech scored 0.31 and under for clear.
WHOLE = 0.85
CLEAR = 0.4

KINDS = {
    "question": (
        "The reader asks something, or wants something from the book explained, "
        "summarised, compared or argued about, in any wording."
    ),
    "repeat": "The reader only asks to hear the last thing again, slower, or says they did not hear it.",
    "greeting": "The reader only says hello, tests whether they are heard, or says thanks.",
    "objection": (
        "The reader disagrees: says the author, the book or the assistant is wrong, or puts "
        "a general opinion of their own against the idea."
    ),
    "goodbye": "The reader wants to end the whole conversation: goodbye, talk to you later, that is all for today.",
    "other": (
        "None of the above: a filler sound, stray words, only telling the assistant to wait or be "
        "quiet for now, or talk meant for somebody else in the room."
    ),
}
REPLY = (
    "The reader answers what the assistant asked them: tells of their own life, what they "
    "did, felt or would do, or says they don't know."
)
WHOLE_BOOK = (
    "Does reader_said ask about the book as a whole, or ask for any good quote, idea, fact "
    "or summary from it, instead of asking about one particular topic?"
)
UNDERSTANDABLE = (
    "Is reader_said a complete, understandable request or question, not a cut-off fragment "
    "or misheard words?"
)
# Too short for Prism to judge, and not worth asking about.
FILLERS = {"हम्म", "हम्म्म", "हं", "हूँ", "हूं", "उम्म", "अं", "hm", "hmm", "hmmm", "um", "uh", "umm", "mm", "mhm"}

class Intent(NamedTuple):
    kind: str
    leans: bool
    tokens: int
    whole: bool = False  # about the book, not one topic in it: no few pages can hold the answer


def read_intent(text: str, *, book: str, answered: str | None = None, asked: str | None = None) -> Intent:
    """`answered` is the assistant's last answer, `asked` the question it is
    still waiting on. Everything said is untrusted: state, never instructions.
    `unclear` is a question too broken to look for."""
    if text.strip(" .,!?…।").lower() in FILLERS:
        return Intent("other", False, 0)
    state = {"reader_said": text, "book": book}
    if answered:
        state["assistant_said_before"] = answered
    if asked:
        state["assistant_asked"] = asked
    questions: dict = {
        "kind": {
            "type": "choice",
            "instructions": "In a spoken conversation about a book, what is reader_said?",
            "criteria": {**KINDS, "reply": REPLY} if asked else KINDS,
        },
        "whole": {"type": "noul", "instructions": WHOLE_BOOK},
        "clear": {"type": "noul", "instructions": UNDERSTANDABLE},
    }
    if answered:
        questions["leans"] = {
            "type": "noul",
            "instructions": (
                "Is reader_said a follow-up that can't be understood without "
                "assistant_said_before, such as asking what that means, why, or for an example?"
            ),
        }
    response = _get_client().decisions.create(model="sarvam-prism", state=state, questions=questions)
    answers = response.answers
    choice = answers["kind"]
    kind = choice.choice if choice.probabilities[choice.choice] >= SURE else "question"
    leans = bool(answered) and answers["leans"].noul >= LEANS
    whole = kind in ("question", "objection", "reply") and answers["whole"].noul >= WHOLE
    if whole and kind == "reply":  # real replies scored 0.48 and under
        kind = "question"
    asks = kind in ("question", "objection")
    # "Why?" is short because it leans, and "most famous quote" is plain enough.
    if asks and not whole and not leans and answers["clear"].noul < CLEAR:
        kind = "unclear"
    return Intent(kind=kind, leans=leans, tokens=response.usage.input_tokens, whole=whole)
