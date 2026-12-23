import pytest

from ingest.gutenberg import fetch_gutenberg_text, strip_boilerplate

FIXTURE = """\
The Project Gutenberg eBook of Meditations
This ebook is for the use of anyone anywhere...

*** START OF THE PROJECT GUTENBERG EBOOK MEDITATIONS ***

MEDITATIONS

By Marcus Aurelius

BOOK FIRST

From my grandfather Verus I learned good morals...

*** END OF THE PROJECT GUTENBERG EBOOK MEDITATIONS ***

Updated editions will replace the previous one...
"""


def test_strip_boilerplate_keeps_only_the_body():
    body = strip_boilerplate(FIXTURE)
    assert body.startswith("MEDITATIONS")
    assert body.endswith("From my grandfather Verus I learned good morals...")
    assert "Project Gutenberg eBook of Meditations" not in body
    assert "Updated editions" not in body


def test_strip_boilerplate_raises_without_markers():
    with pytest.raises(ValueError):
        strip_boilerplate("no markers here at all")


@pytest.mark.network
def test_fetch_real_meditations_text():
    text = fetch_gutenberg_text(2680)
    assert "*** START OF THE PROJECT GUTENBERG EBOOK" in text
    body = strip_boilerplate(text)
    assert "MEDITATIONS" in body[:200]
    assert "By Marcus Aurelius" in body[:200]


@pytest.mark.network
def test_fetch_real_text_has_no_carriage_returns():
    # Gutenberg serves \r\n — left in, a model's verbatim-quote citation
    # never exact-matches the stored page text (found live in P5).
    text = fetch_gutenberg_text(2680)
    assert "\r" not in text
