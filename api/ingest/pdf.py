"""A reader's own PDF, as the pages of a book. The text is read here, for free;
only a PDF that is pictures of pages goes to Sarvam (ingest/scan.py). Every page
keeps the number the PDF itself gives it, so a citation matches the reader's file."""

import re
import statistics
import threading
from collections import Counter
from collections.abc import Callable
from typing import NamedTuple

import pypdfium2 as pdfium

from ingest.paginate import paginate

MOST_PAGES = 600
LONGEST_PAGE = 4000  # characters: more than this is cut in two, as one search can't tell its parts apart
MOST_ON_A_PAGE = 20_000  # characters: no page of a book has more, and every one is paid for when it is made searchable
FEW = 40  # letters: a page with fewer has no text to speak of
SCANNED = 0.5  # of the pages without text: this is a scan
PDF_LOCK = threading.Lock()  # PDFium does one thing at a time, whichever document it is for


class Page(NamedTuple):
    label: str
    text: str


class Unreadable(Exception):
    """Carries the reason, in one of the words routes/books.py has a sentence for."""


def open_pdf(data: bytes) -> pdfium.PdfDocument:
    if b"%PDF-" not in data[:1024]:
        raise Unreadable("not_pdf")
    with PDF_LOCK:
        try:
            doc = pdfium.PdfDocument(data)
            pages = len(doc)
        except pdfium.PdfiumError as exc:
            raise Unreadable("locked" if "password" in str(exc).lower() else "broken") from exc
    if not pages:
        raise Unreadable("broken")
    if pages > MOST_PAGES:
        raise Unreadable("too_long")
    return doc


def read_pages(doc: pdfium.PdfDocument, tell: Callable[[int], None] = lambda done: None) -> list[Page]:
    """The text as the file has it, line for line. `tell` hears how many pages are done."""
    pages = []
    for i in range(len(doc)):
        with PDF_LOCK:
            try:
                page = doc[i]
                text = page.get_textpage().get_text_range()[:MOST_ON_A_PAGE]
                label = doc.get_page_label(i)
            except pdfium.PdfiumError:  # one bad page doesn't cost the reader the book
                text, label = "", ""
        pages.append(Page(label.strip()[:20] or str(i + 1), text.replace("\r\n", "\n").replace("\r", "\n")))
        tell(i + 1)
    return pages


def letters(text: str) -> int:
    return sum(c.isalpha() for c in text)


def is_scan(pages: list[Page]) -> bool:
    """Pictures of pages, or a text layer in a script of its own that nobody can read."""
    bare = sum(letters(p.text) < FEW for p in pages)
    if bare > SCANNED * len(pages):
        return True
    text = "".join(p.text for p in pages)
    broken = sum(c == "\ufffd" or "\ue000" <= c <= "\uf8ff" for c in text)
    return broken > 0.1 * len(text)


# ------------------------------------------------------------------- from lines to paragraphs

_FOLIO = re.compile(r"[\W_]*(page\s+)?(\d{1,4}|[ivxlc]{1,7})([\W_]*(of|/)?[\W_]*\d{1,4})?[\W_]*", re.I)
_BROKEN_WORD = re.compile(r"(?<=[a-z])[-\u00ad\u0002\ufffe]\n(?=[a-z])")
_ODD = re.compile("[\u0000-\u0008\u000b-\u001f\u00ad\ufffe\ufffd]")
_ENDS = re.compile(r"[.!?:;।…][\"'”’)\]]*$")


def _head(line: str) -> str:
    return re.sub(r"[\W\d_]+", " ", line).strip().casefold()


def _running(pages: list[list[str]]) -> set[str]:
    """The first and last lines that come again and again: the title or a chapter at the head of every page."""
    ends = Counter(h for lines in pages if lines for h in {_head(lines[0]), _head(lines[-1])} if h)
    return {h for h, n in ends.items() if n >= max(3, 0.1 * len(pages))}


def _strip_ends(lines: list[str], running: set[str]) -> list[str]:
    for _ in range(2):  # a page number may stand over or under the title
        for at in (0, -1):
            if len(lines) > 1 and (_FOLIO.fullmatch(lines[at]) or _head(lines[at]) in running):
                lines = lines[1:] if at == 0 else lines[:-1]
    return lines


def _paragraphs(lines: list[str]) -> str:
    """A PDF knows lines, not paragraphs. A line ends one when it stops well short of the others."""
    if not lines:
        return ""
    full = statistics.quantiles([len(x) for x in lines], n=10)[-1] if len(lines) > 1 else len(lines[0])
    out = lines[0]
    for before, line in zip(lines, lines[1:]):
        short = len(before) < 0.8 * full
        heading = len(before) < 0.6 * full and not _ENDS.search(before) and before[-1:] != "," and before[:1].isupper() and line[:1].isupper()
        out += ("\n\n" if (short and _ENDS.search(before)) or heading else "\n") + line
    return _BROKEN_WORD.sub("", out)


def tidy(pages: list[Page]) -> list[Page]:
    """What a reader reads: no running heads or page numbers, whole words, real paragraphs."""
    split = [[_x for x in p.text.split("\n") if (_x := re.sub(r"[ \t]+", " ", x).strip())] for p in pages]
    running = _running(split)
    out = []
    for page, lines in zip(pages, split):
        text = _ODD.sub("", _paragraphs(_strip_ends(lines, running)))
        if letters(text):
            out.append(Page(page.label, text))
    return out


def bound(pages: list[Page]) -> list[Page]:
    """The pages as they are stored: one for each of the PDF's own, unless that is very long."""
    out = []
    for page in pages:
        whole = "\n\n".join(paginate(page.text))
        parts = [whole] if len(whole) <= LONGEST_PAGE else paginate(_cut(page.text), LONGEST_PAGE // 2)
        out += [Page(page.label, p) for p in parts]
    return out


def _cut(text: str) -> str:
    """Paragraphs too long to be a page of their own are ended between two sentences."""
    parts = []
    for para in re.split(r"\n\s*\n", text):
        while len(para) > LONGEST_PAGE // 2:
            at = max(para.rfind(e, 0, LONGEST_PAGE // 2) for e in (". ", ".\n", "? ", "! ", "। ")) + 1
            at = at if at > 200 else LONGEST_PAGE // 2
            parts.append(para[:at])
            para = para[at:].lstrip()
        parts.append(para)
    return "\n\n".join(parts)


_ENGLISH = {"the", "of", "and", "to", "in", "a", "is", "that", "it", "was", "for", "with"}


def language(pages: list[Page]) -> str:
    """`en` when it reads like English; anything else is `other`. The narrator reads English and translates from it."""
    words = re.findall(r"[^\W\d_]+", " ".join(p.text for p in pages[:60]).lower())
    return "en" if words and sum(w in _ENGLISH for w in words) > 0.12 * len(words) else "other"
