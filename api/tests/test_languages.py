"""Everything said in fixed words is there in each language, and each language is one Sarvam can speak."""

import re
import unicodedata
from pathlib import Path

import pytest

import ask_service
import hall_guide
import narration
import score
import speech
import talk_service
from db import init_db
from languages import LANGUAGES, heard_as

ELEVEN = {"en-IN", "hi-IN", "mr-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"}
SAID = {
    "not found": ask_service.NOT_FOUND_ANSWERS,
    "parse failure": ask_service.PARSE_FAILURE_ANSWERS,
    "verdict": score.FALLBACK_VERDICTS,
    "come": hall_guide.COME,
    "there": hall_guide.THERE,
    **{f"hall {kind}": lines for kind, lines in hall_guide.LINES.items()},
    **{f"solar {wish}": lines for wish, lines in hall_guide.SOLAR_LINES.items()},
    **{f"book {kind}": lines for kind, lines in talk_service.LINES.items()},
}


def _everything(code: str) -> list[str]:
    lines = [lines[code] for lines in SAID.values()] + list(hall_guide.NAMES[code].values())
    return lines + [text for line in hall_guide.PLACES[code].values() for text in line]


def test_there_are_eleven_and_the_page_has_the_same_ones():
    page = (Path(__file__).parents[2] / "web/lib/languages.ts").read_text(encoding="utf-8")
    assert set(LANGUAGES) == ELEVEN == set(re.findall(r'code: "([a-z]{2}-IN)"', page))


@pytest.mark.parametrize("code", sorted(ELEVEN))
def test_every_line_is_there(code):
    assert all(code in lines for lines in SAID.values())
    assert set(hall_guide.PLACES[code]) == set(hall_guide.PLACES["en-IN"])
    assert set(hall_guide.NAMES[code]) == set(hall_guide.SPOTS)
    for lines in (hall_guide.COME, hall_guide.THERE):
        assert lines[code].count("{}") == 1
    assert all(text.strip() and len(text) <= 160 for text in _everything(code))


@pytest.mark.parametrize("code", sorted(ELEVEN - {"en-IN"}))
def test_lines_are_in_their_own_script(code):
    script = {"Gurmukhi": "GURMUKHI", "Odia": "ORIYA"}.get(LANGUAGES[code].script, LANGUAGES[code].script.upper())
    for text in _everything(code):
        for c in re.sub(r"Read Book|PDF|\{\}", "", text):
            if c.isalpha() or unicodedata.category(c).startswith("M"):
                assert unicodedata.name(c).startswith(script), f"{c!r} in {text!r}"


def test_smriti_and_the_narrators_have_voices_of_the_language_and_never_the_same():
    """A narrator's voice is how the day's allowance of narration is told from her answers."""
    for code, language in LANGUAGES.items():
        tag = {"od": "or"}.get(code[:2], code[:2])
        for voice in (language.voice, language.narrator):
            if speech.model_of(voice) == speech.TTS_MODEL:
                assert voice.split("_")[1] == tag
    assert not set(speech.SPEAKERS.values()) & set(narration.VOICES.values())


def test_every_voice_is_a_womans():
    """The user's rule. A new voice belongs here only once somebody has heard her: the names alone don't tell."""
    women = {"aditi", "anagha", "aparna", "barsha", "chaitra", "ipsita", "ishita", "kavitha", "lavanya", "meenakshi", "mrunal", "pooja", "roopa", "simran", "suchitra", "suhani", "thenmozhi"}
    assert {voice.split("_")[0] for language in LANGUAGES.values() for voice in (language.voice, language.narrator)} <= women


def test_each_voice_is_asked_of_its_own_model():
    assert speech.model_of("ishita") == "bulbul:v3" and speech.model_of("simran_en_customer") == "bulbul:v4-flash"


def test_odia_has_another_code_where_it_is_heard():
    assert heard_as("od-IN") == "or-IN" and heard_as("ta-IN") == "ta-IN"


def test_the_question_which_language_is_in_english_whatever_is_spoken(tmp_path):
    asked = hall_guide.places(init_db(tmp_path / "app.db"), "ta-IN")["language"]
    assert asked["language_code"] == "en-IN" and asked["line"] == hall_guide.ASK.full
