from types import SimpleNamespace as NS

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import narration
import speech
from auth import get_current_user_id
from books_repo import insert_book
from cost import log_usage
from db import get_connection, init_db
from deps import get_db
from routes import audio, narration as route

LONG = " ".join(f"This is plain sentence number {w} of the page." for w in ["one", "two", "three", "four"] * 12)
PAGES = [f"First. {LONG}", "[Only an editor's remark.]", "The third page speaks.", "The last page speaks."]


# ---- what is read out

@pytest.mark.parametrize("page, said", [
    ("War is deception. [1]\n\n[1] See the introduction.\n\nMove fast.", "War is deception.\n\nMove fast."),
    ("18. All warfare is _deception_.\n\n[Tu Mu [a poet] doubts it.\n\nAt length.]", "18. All warfare is deception."),
    ("of the remark before.]\n\nMove fast.\n\n[A remark that runs", "Move fast."),
    ("[A remark.]\n\n19.", ""),
])
def test_notes_and_remarks_are_not_read_out(page, said):
    assert narration.script(page) == said


def test_clips_hold_every_word_and_the_first_is_short():
    text = narration.script(PAGES[0])
    cut = narration.clips(text)
    assert " ".join(cut) == text
    assert len(cut[0]) <= narration.FIRST and all(len(c) <= narration.REST for c in cut)
    assert all(c.endswith(".") for c in cut)


def test_a_sentence_without_end_is_still_cut_to_what_the_voice_takes():
    cut = narration.clips("word " * 2000)
    assert max(map(len, cut)) <= narration.REST and " ".join(cut).split() == ["word"] * 2000


def test_a_numbered_paragraph_keeps_its_number():
    assert not any(c.endswith("7.") for c in narration.clips(f"{LONG}\n\n7. Heaven is night and day. " * 5))


# ---- the route

@pytest.fixture
def sarvam(monkeypatch, tmp_path):
    """Stands in for Sarvam and counts what it is asked for."""
    asked = NS(spoken=[], translated=0, finish="stop")

    def convert_stream(**kwargs):
        asked.spoken.append(kwargs)
        yield b"RIFF"

    def completions(**kwargs):
        asked.translated += 1
        asked.page = kwargs["messages"][-1]["content"]
        message = NS(content=f"अनुवाद {asked.translated}। दूसरा वाक्य।")
        return NS(choices=[NS(message=message, finish_reason=asked.finish)],
                  usage=NS(prompt_tokens=300, completion_tokens=90, prompt_tokens_details=None))

    client = NS(text_to_speech=NS(convert_stream=convert_stream), chat=NS(completions=completions))
    monkeypatch.setattr(speech, "_get_client", lambda: client)
    monkeypatch.setattr(narration, "_get_client", lambda: client)
    monkeypatch.setattr(speech, "AUDIO_DIR", tmp_path)
    monkeypatch.setattr(speech.config, "TTS_ENGINE", "sarvam")
    return asked


@pytest.fixture
def client(tmp_path):
    conn = init_db(tmp_path / "app.db")
    insert_book(conn, title="Any Book", source="gutenberg", pages=PAGES)
    insert_book(conn, title="The Prince", source="gutenberg", pages=["Contents."] * 23 + ["To the reader. CHAPTER I. All states.", "More."])
    conn.close()
    app = FastAPI()
    app.include_router(route.router)
    app.include_router(audio.router)

    def db():
        c = get_connection(tmp_path / "app.db")
        try:
            yield c
        finally:
            c.close()

    app.dependency_overrides[get_db] = db
    app.dependency_overrides[get_current_user_id] = lambda: "u1"
    return TestClient(app)


def test_opening_a_page_makes_no_sound(client, sarvam):
    page = client.get("/books/1/narration/1").json()
    assert (page["page_no"], page["prev"], page["next"], page["next_saved"]) == (1, None, 3, False)
    assert len(page["clips"]) > 2 and not any(c["saved"] for c in page["clips"])
    assert sarvam.spoken == [] and sarvam.translated == 0


def test_only_the_clip_asked_for_is_made_and_only_once(client, sarvam, tmp_path):
    url = client.get("/books/1/narration/1").json()["clips"][0]["audio_url"]
    assert client.get(url).content == client.get(url).content == b"RIFF"
    assert [s["speaker"] for s in sarvam.spoken] == ["shubh_en_audiobook"]
    assert [c["saved"] for c in client.get("/books/1/narration/1").json()["clips"]][:2] == [True, False]
    rows = get_connection(tmp_path / "app.db").execute("SELECT service FROM usage_log").fetchall()
    assert [r["service"] for r in rows] == ["audiobook"]


def test_a_page_of_notes_is_passed_over_both_ways(client, sarvam):
    page = client.get("/books/1/narration/2").json()
    assert (page["page_no"], page["prev"], page["next"]) == (3, 1, 4)
    assert client.get("/books/1/narration/4").json()["next"] is None
    assert client.get("/books/1/narration/5").status_code == 404


def test_a_book_begins_after_its_introduction(client, sarvam):
    page = client.get("/books/2/narration/0").json()
    assert (page["page_no"], page["prev"], page["clips"][0]["chars"]) == (24, None, len("CHAPTER I. All states."))


def test_a_saved_next_page_is_known_to_be_free(client, sarvam):
    for clip in client.get("/books/1/narration/3").json()["clips"]:
        client.get(clip["audio_url"])
    assert client.get("/books/1/narration/1").json()["next_saved"] is True


def test_a_page_is_translated_once_for_each_language(client, sarvam):
    first = client.get("/books/1/narration/3?lang=hi-IN").json()
    assert client.get("/books/1/narration/3?lang=hi-IN").json() == first
    assert sarvam.translated == 1 and sarvam.page == "The third page speaks."  # a label beside it would be read out too
    client.get(first["clips"][0]["audio_url"])
    assert sarvam.spoken[0]["language_code"] == "hi-IN" and sarvam.spoken[0]["speaker"] == "roopa_hi_narration"
    client.get("/books/1/narration/3?lang=mr-IN")
    assert sarvam.translated == 2


def test_half_a_translation_is_not_kept_but_is_charged(client, sarvam, tmp_path):
    sarvam.finish = "length"
    assert client.get("/books/1/narration/3?lang=hi-IN").status_code == 502
    conn = get_connection(tmp_path / "app.db")
    assert conn.execute("SELECT COUNT(*) FROM translations").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM usage_log").fetchone()[0] > 0


def test_past_the_days_allowance_only_saved_clips_play(client, sarvam, monkeypatch, tmp_path):
    clips = client.get("/books/1/narration/1").json()["clips"]
    assert client.get(clips[0]["audio_url"]).status_code == 200
    monkeypatch.setattr(narration.config, "NARRATION_DAILY_CHARS", clips[0]["chars"] + 1)
    refused = client.get(clips[1]["audio_url"])
    assert (refused.status_code, refused.json()["detail"]) == (429, "allowance")
    assert client.get(clips[0]["audio_url"]).status_code == 200
    assert len(sarvam.spoken) == 1


def test_smritis_own_voice_does_not_use_up_the_allowance(tmp_path, monkeypatch):
    conn = init_db(tmp_path / "t.db")
    monkeypatch.setattr(narration.config, "NARRATION_DAILY_CHARS", 100)
    log_usage(conn, service="text-to-speech", unit_type="chars", units=90)
    log_usage(conn, service="audiobook", unit_type="chars", units=30)
    assert narration.allowance_left(conn) == 70


@pytest.mark.parametrize("path, status", [("/books/9/narration/1", 404), ("/books/1/narration/1?lang=xx", 400)])
def test_bad_requests(client, sarvam, path, status):
    assert client.get(path).status_code == status


def test_without_sarvams_voice_it_says_so(client, monkeypatch):
    monkeypatch.setattr(speech.config, "TTS_ENGINE", "device")
    assert client.get("/books/1/narration/1").status_code == 503


def test_narration_needs_a_session():
    app = FastAPI()
    app.include_router(route.router)
    assert TestClient(app).get("/books/1/narration/1").status_code == 401
