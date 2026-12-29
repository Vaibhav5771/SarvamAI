"""One remark in a call: find out what it is, and hand it to the code that
already knows what to do with it. Sound is never made here, only promised."""

import sqlite3

from ask_service import _speak, handle_ask
from books_repo import get_book
from cost import log_usage
from intent import read_intent
from languages import words
from reply_service import handle_reply

# The same few words every time, so each is paid for once per language.
LINES = {
    "greeting": {
        "en-IN": "I'm here, and I can hear you. What would you like to ask about this book?",
        "hi-IN": "मैं यहीं हूँ, और आपको सुन रही हूँ। इस किताब के बारे में क्या पूछना चाहेंगे?",
        "mr-IN": "मी इथेच आहे, आणि तुमचं ऐकते आहे. या पुस्तकाबद्दल काय विचारायचं आहे?",
        **words("book", "greeting"),
    },
    "goodbye": {
        "en-IN": "It was good reading with you. See you soon.",
        "hi-IN": "आपके साथ पढ़कर अच्छा लगा। फिर मिलेंगे।",
        "mr-IN": "तुमच्यासोबत वाचून छान वाटलं. पुन्हा भेटू.",
        **words("book", "goodbye"),
    },
    "unclear": {
        "en-IN": "I didn't catch that. Could you say it again?",
        "hi-IN": "मैं ठीक से सुन नहीं पाई। क्या आप फिर से कहेंगे?",
        "mr-IN": "मला नीट ऐकू आलं नाही. पुन्हा सांगाल का?",
        **words("book", "unclear"),
    },
}


def handle_talk(
    conn: sqlite3.Connection,
    *,
    user_id: str,
    book_id: int,
    text: str,
    lang: str,
    at_page: int | None = None,
    selected_text: str | None = None,
    mode: str | None = None,
    turn: sqlite3.Row | None = None,
    listening: bool = False,
) -> dict:
    """`turn` is the last one of this call. Returns {"kind", ...}: `question` with
    everything /ask gives, `reply` with everything /reply gives, `greeting`,
    `goodbye` and `unclear` with a line to say, `repeat` and `other` with nothing."""
    answered = turn["answer"] if turn else None
    asked = turn["turn_back"] if turn and turn["reply"] is None else None
    heard = read_intent(text, book=get_book(conn, book_id)["title"], answered=answered, asked=asked)
    if heard.tokens:
        log_usage(conn, service="sarvam-prism", unit_type="input_tokens", units=heard.tokens)

    if heard.kind == "reply" and turn and asked:
        return {"kind": "reply", "turn_id": turn["id"], **handle_reply(conn, turn=turn, reply=text, lang=lang, lazy=True)}
    if heard.kind in LINES:
        line = LINES[heard.kind].get(lang, LINES[heard.kind]["en-IN"])
        return {"kind": heard.kind, "line": line, **_speak(conn, None, line, lang, lazy=True)}
    if heard.kind in ("repeat", "other"):
        return {"kind": heard.kind}
    if heard.kind == "objection":
        mode = "argue"  # they started it
    return {
        "kind": "question",
        "question": text,
        **handle_ask(
            conn, user_id=user_id, book_id=book_id, question=text, at_page=at_page,
            selected_text=selected_text, lang=lang, mode=mode,
            earlier=(turn["question"], answered) if turn and heard.leans else None,
            lazy=True, whole=heard.whole, listening=listening,
        ),
    }
