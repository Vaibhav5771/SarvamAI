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


class HallIntent(NamedTuple):
    kind: str
    on_topic: bool
    tokens: int
    go: str | None = None  # where they want to be taken now: a place, or BOOK
    inside: bool = False  # asks what one of the full books says, which only its pages can answer
    wish: str | None = None  # what the solar system is to show: a key of SOLAR_WISHES


# Measured on 27 Dec with 34 remarks for a guide and 22 others, in three languages:
# 0.47 and over against 0.08 and under.
ON_TOPIC = 0.25
HALL_KINDS = {
    "question": "The reader asks or wants something: to know, to be shown or taken somewhere, to be told what to read.",
    **{k: KINDS[k] for k in ("repeat", "greeting", "goodbye")},
    "other": KINDS["other"] + " Also a bare ok, yes, or I see.",
}
HALL = (
    "A walk-in library in 3D. It has cabinets of books with glass doors that open, books that can be taken out, read and marked "
    "as favourites, listening desks with headphones and a tablet for audiobooks in eleven languages, a model of the solar system whose planets can be moved, flown to and asked about, a front desk where readers upload a PDF or book of their own, My Shelf for the books they brought, and a guide, Smriti, who "
    "answers, recommends books to anyone, also to someone bored or unsure what to read, and walks readers to a cabinet or desk. "
    "Framed portraits hang beside the cabinets: Tolkien, Einstein, Tesla, Sun Tzu, Marcus Aurelius, Steve Jobs, Leonardo da Vinci and Howard Hughes."
)
HALL_TOPIC = (
    "Could reader_said be meant for the guide of this library? Yes for anything about the library, how to use or find "
    "something in it, the guide and what she can do, any book, story or character, any writer, philosopher, scientist or historical figure and their ideas, the portraits, pictures or photo frames on the walls and the people in them, what to read or listen to, uploading or adding a book or PDF, being bored or having time to spare, and reading "
    "itself. No for matters that have nothing to do with books or this place, such as weather, sport, news, prices, sums, "
    "code, recipes or errands."
)


# Measured the same day: 21 wishes to go somewhere scored 0.85 and over, and where to was right each time. 23 other remarks
# scored 0.60 and under, but for "how do I go back?" and "which books can I listen to?", where walking there answers too.
GOING = 0.83
INSIDE_AT = 0.5  # ten such questions scored 0.61 and over, thirteen others 0.40 and under
INSIDE = (
    "Does reader_said ask what the text of Meditations, Walden, The Art of War or The Prince says, teaches or advises on some "
    "subject, or ask for a quote, a passage or a chapter of it? No if they ask in general what the book is about, who wrote it, "
    "when, where it stands, whether it can be read here, or about any other book."
)
BOOK = "book"
TAKE = (
    "Is reader_said a wish to be somewhere else in the library now? Yes when they ask to go, be taken, be brought, or be shown "
    "a section, the solar system or a planet, one book by its title, or their own books; say let's go to or let's see a section; ask to go back; agree to an offer to go in "
    "assistant_said_before; say that they want to listen to an audiobook; or say that they want to upload, add or bring a book or PDF of their own. No when they ask a question to learn something: where "
    "something is, whether or how something can be done, whether a book is here, what to read. No when they only tell what "
    "they would like to read."
)
WHERE = {
    "entrance": "Back to the entrance, the start, or the whole view of the library.",
    "audiobooks": "The listening desks: to listen to a book, an audiobook, or use the headphones.",
    "fiction": "The Fiction cabinet: novels and stories as a section.",
    "science": "The Science cabinet as a section.",
    "technology": "The Technology cabinet: computers and engineering as a section.",
    "history": "The History cabinet as a section.",
    "philosophy": "The Philosophy cabinet as a section.",
    "business": "The Business cabinet: management and money as a section.",
    "biography": "The Biography cabinet: lives and autobiographies as a section.",
    "mystery": "The Mystery cabinet: detective and crime stories as a section.",
    "frontdesk": "The front desk: to bring, upload or add a book or PDF of their own.",
    "solar": "The solar system: the model of the Sun, the Moon and the planets on its table, or to see one of them.",
    "mine": "My Shelf: the reader's own cabinet, with the books they brought themselves.",
    BOOK: "To one book they name by its title, or to the books of one author, without naming a section.",
}


BODIES = {
    "sun": "the Sun", "mercury": "Mercury", "venus": "Venus", "earth": "the Earth", "moon": "the Moon", "mars": "Mars", "jupiter": "Jupiter or its moons",
    "saturn": "Saturn or its rings", "uranus": "Uranus", "neptune": "Neptune",
}
# What can be asked of the solar system: WISHES in web/features/library3d/scenes/SolarScene/solar.ts, and "date".
SOLAR_WISHES = {
    **{f"near:{b}": f"To go to, see or be shown {name} from close by." for b, name in BODIES.items()},
    "back": "To zoom out, or see all the planets again.",
    "faster": "To make time or the planets go faster.",
    "slower": "To make time or the planets go slower.",
    "stop": "To stop or pause time or the planets.",
    "go": "To let time or the planets move again.",
    "backwards": "To let time run backwards.",
    "transit": "To see Venus pass in front of the Sun.",
    "star": "To see why a near star seems to shift: parallax.",
    "today": "To see where the planets are today, or now.",
    "date": "To see the planets on some other day they name, such as a birthday.",
    "none": "Nothing of these: a question to learn something, or a remark about something else.",
}
WISHING = 0.5
SKY = " Also yes for anything about the Sun, the Moon, planets, stars, space, eclipses, astronomers, what it is like on a planet or whether one could live there, and how people have seen the heavens."


def _wish(answer) -> str | None:
    """A question about Mars is no wish to see it, so a doubtful one is none."""
    return answer.choice if answer.choice != "none" and answer.probabilities[answer.choice] >= WISHING else None


def _wish_question() -> dict:
    return {"type": "choice", "instructions": "The reader stands at a model of the solar system. What does reader_said ask it to do or show now?", "criteria": SOLAR_WISHES}


def read_solar_wish(text: str) -> tuple[str | None, int]:
    """For one who asks from elsewhere in the hall: what to show when they get there, and the tokens it took."""
    response = _get_client().decisions.create(model="sarvam-prism", state={"reader_said": text}, questions={"wish": _wish_question()})
    return _wish(response.answers["wish"]), response.usage.input_tokens


def read_hall_intent(text: str, *, answered: str | None = None, solar: bool = False, seeing: str | None = None) -> HallIntent:
    """The same for a remark made in the hall, where no book is open: what it is, and
    whether it is anything a library's guide should answer."""
    if text.strip(" .,!?…।").lower() in FILLERS:
        return HallIntent("other", False, 0)
    state = {"reader_said": text, "library": HALL}
    topic = HALL_TOPIC + (SKY if solar else "")
    if seeing in BODIES:
        state["reader_is_looking_at"] = BODIES[seeing]
    if answered:
        state["assistant_said_before"] = answered
        topic += " A follow-up to assistant_said_before, such as why, or tell me more, is one too."
    response = _get_client().decisions.create(
        model="sarvam-prism",
        state=state,
        questions={
            "kind": {"type": "choice", "instructions": "In a spoken conversation with the guide of a library, what is reader_said?", "criteria": HALL_KINDS},
            "topic": {"type": "noul", "instructions": topic},
            "clear": {"type": "noul", "instructions": UNDERSTANDABLE},
            "inside": {"type": "noul", "instructions": INSIDE},
            "take": {"type": "noul", "instructions": TAKE},
            "where": {"type": "choice", "instructions": "Which place in the library is reader_said about, or, if they agree to go, which one was offered in assistant_said_before?", "criteria": WHERE},
            **({"wish": _wish_question()} if solar else {}),
        },
    )
    answers = response.answers
    choice = answers["kind"]
    kind = choice.choice if choice.probabilities[choice.choice] >= SURE else "question"
    wish = _wish(answers["wish"]) if solar else None
    if wish and (answers["take"].noul < GOING or answers["where"].choice == "solar"):
        return HallIntent("question", True, response.usage.input_tokens, wish=wish)
    if answers["take"].noul >= GOING:  # also when "let's go back" reads like a goodbye
        return HallIntent("question", True, response.usage.input_tokens, answers["where"].choice)
    inside = kind == "question" and answers["inside"].noul >= INSIDE_AT
    on_topic = inside or answers["topic"].noul >= ON_TOPIC
    if kind == "question" and not on_topic and answers["clear"].noul < CLEAR:
        kind = "unclear"
    return HallIntent(kind, on_topic, response.usage.input_tokens, inside=inside)
