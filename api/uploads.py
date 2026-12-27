"""A book a reader brings: from the PDF they hand over at the front desk to its
place on their shelf. It is theirs alone, and the file itself is never kept."""

import logging
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

import pypdfium2 as pdfium

import config
import narration
import speech
from answer import AnswerParseError
from ask_service import _log_chat_usage
from book_form import Suggestion, pick_genre, read_card
from books_repo import get_book, store_pages
from cost import log_usage
from db import get_connection
from embed_service import ensure_book_embedded
from hall_guide import BOOKS
from ingest import scan
from ingest.pdf import PDF_LOCK, Unreadable, bound, is_scan, language, read_pages, tidy

log = logging.getLogger(__name__)
MOST_BOOKS = 20  # one reader's
EVERY = 10  # pages between two reports of progress


def begin(conn: sqlite3.Connection, user_id: str, pages: int) -> int:
    """A new draft. The last one, if it was never saved, makes way for it."""
    for row in conn.execute("SELECT id FROM books WHERE owner_user_id = ? AND state != 'saved'", (user_id,)).fetchall():
        remove(conn, row["id"], user_id)
    cur = conn.execute(
        "INSERT INTO books (title, source, owner_user_id, n_pages, state, pages_done, created_at) VALUES ('', 'upload', ?, ?, 'reading', 0, ?)",
        (user_id, pages, datetime.now(timezone.utc).isoformat()),
    )
    conn.commit()
    return cur.lastrowid


def saved_count(conn: sqlite3.Connection, user_id: str) -> int:
    return conn.execute("SELECT COUNT(*) FROM books WHERE owner_user_id = ? AND state = 'saved'", (user_id,)).fetchone()[0]


def draft_of(conn: sqlite3.Connection, user_id: str) -> dict | None:
    row = conn.execute("SELECT id FROM books WHERE owner_user_id = ? AND state IN ('reading', 'draft') ORDER BY id DESC", (user_id,)).fetchone()
    return get_book(conn, row["id"]) if row else None


def _set(conn: sqlite3.Connection, book_id: int, **values) -> None:
    names = ", ".join(f"{k} = ?" for k in values)  # our own column names, never a reader's words
    conn.execute(f"UPDATE books SET {names} WHERE id = ?", (*values.values(), book_id))
    conn.commit()


def scans_left(conn: sqlite3.Connection) -> int:
    """Pages Sarvam may still read today, for everyone together."""
    today = datetime.now(timezone.utc).date().isoformat()
    spent = conn.execute("SELECT COALESCE(SUM(units), 0) FROM usage_log WHERE service = 'doc-ai-parse' AND ts >= ?", (today,)).fetchone()[0]
    return max(0, config.SCAN_DAILY_PAGES - int(spent))


def bind(book_id: int, doc: pdfium.PdfDocument, filename: str) -> None:
    """The whole job, after the reader has their answer: pages, then the card. Runs on its own connection."""
    conn = get_connection(config.DATABASE_PATH)
    try:
        _bind(conn, book_id, doc, filename)
    except Unreadable as exc:
        _set(conn, book_id, state="failed", problem=str(exc))
    except Exception as exc:  # noqa: BLE001 - whatever it was, the reader is waiting at the desk to be told
        log.warning("binding failed: %s", type(exc).__name__)
        _set(conn, book_id, state="failed", problem="broken")
    finally:
        with PDF_LOCK:
            doc.close()
        conn.close()


def _bind(conn: sqlite3.Connection, book_id: int, doc: pdfium.PdfDocument, filename: str) -> None:
    def tell(done: int) -> None:
        if done % EVERY == 0:
            _set(conn, book_id, pages_done=done)

    raw = read_pages(doc, tell)
    if is_scan(raw):
        if len(raw) > scan.MOST_PAGES:
            raise Unreadable("long_scan")
        if scans_left(conn) < len(raw):
            raise Unreadable("scans_spent")
        _set(conn, book_id, pages_done=0)
        try:
            pages = scan.scan_pages(doc, [p.label for p in raw], lambda n: log_usage(conn, service="doc-ai-parse", unit_type="pages", units=n), lambda done: _set(conn, book_id, pages_done=done))
        except Unreadable:
            raise
        except Exception as exc:  # noqa: BLE001 - the SDK, httpx and zipfile each raise their own
            log.warning("scan failed: %s", type(exc).__name__)
            raise Unreadable("sarvam") from exc
    else:
        pages = tidy(raw)
    if not pages:
        raise Unreadable("empty")
    lang = language(pages)
    with PDF_LOCK:
        meta = doc.get_metadata_dict()
    pages = bound(pages)
    store_pages(conn, book_id, [(p.label, p.text) for p in pages])
    if get_book(conn, book_id) is None:
        return  # another file was handed over meanwhile
    card = suggest(conn, "\n\n".join(p.text for p in pages[:12]), {"file name": Path(filename).stem, "title": meta.get("Title", ""), "author": meta.get("Author", "")})
    _set(conn, book_id, state="draft", lang=lang, n_pages=len(pages), pages_done=len(raw), title=card.title, author=card.author, genre=card.genre, about=card.about)


def suggest(conn: sqlite3.Connection, beginning: str, notes: dict[str, str]) -> Suggestion:
    """An empty card if Sarvam can't be asked: the reader can write it all."""
    card = Suggestion("", "", "", "")
    try:
        card, usage = read_card(beginning, notes)
        _log_chat_usage(conn, usage)
        genre, tokens = pick_genre(card.title, card.about, beginning)
        log_usage(conn, service="sarvam-prism", unit_type="input_tokens", units=tokens)
        return card._replace(genre=genre)
    except AnswerParseError as exc:
        _log_chat_usage(conn, exc.usage)  # it was billed all the same
    except Exception as exc:  # noqa: BLE001 - no card is worth losing the book for
        log.warning("card not filled in: %s", type(exc).__name__)
    return card


def save(conn: sqlite3.Connection, book_id: int, **form) -> dict:
    _set(conn, book_id, state="saved", **form)
    return get_book(conn, book_id)


def make_searchable(book_id: int) -> None:
    """Before the first question is asked, so nobody waits for it. If it fails, that question does it."""
    conn = get_connection(config.DATABASE_PATH)
    try:
        tokens = ensure_book_embedded(conn, book_id, get_book(conn, book_id)["title"])
        if tokens:
            log_usage(conn, service="embeddinggemma-2", unit_type="input_tokens", units=tokens)
    except Exception as exc:  # noqa: BLE001
        log.warning("embedding put off: %s", type(exc).__name__)
    finally:
        conn.close()


def _clips(conn: sqlite3.Connection, book_id: int) -> set[str]:
    """Every sound that says something of this book: its pages read out, and the answers about it."""
    said = {(c, lang, narration.VOICES[lang]) for lang in narration.VOICES for row in conn.execute("SELECT page_no FROM pages WHERE book_id = ?", (book_id,)) for c in narration.clips(narration.words(conn, book_id, row["page_no"], lang) or "")}
    said |= {
        (text, lang, speech.speaker_for(lang)) for lang in speech.SPEAKERS for row in conn.execute("SELECT answer, turn_back FROM turns WHERE book_id = ? AND grounding != 'not_found'", (book_id,)) for text in row if text
    }
    return {speech._audio_hash(text, voice, lang) for text, lang, voice in said}


def remove(conn: sqlite3.Connection, book_id: int, user_id: str) -> None:
    """The book and all that was made from it."""
    for hash_ in _clips(conn, book_id):
        row = conn.execute("SELECT path FROM audio WHERE hash = ?", (hash_,)).fetchone()
        if row:
            try:
                Path(row["path"]).unlink(missing_ok=True)
            except OSError:  # Windows, while it is being played
                continue
            conn.execute("DELETE FROM audio WHERE hash = ?", (hash_,))
    book = get_book(conn, book_id)
    mark = [book["title"], book["author"] or ""]
    if not any(mark in shelf for shelf in BOOKS.values()):  # the library's own book of that name keeps its mark
        conn.execute("DELETE FROM kept_books WHERE user_id = ? AND title = ? AND author = ?", (user_id, *mark))
    for table in ("turns", "memory", "reading_progress", "translations", "vectors", "chunks", "pages"):
        conn.execute(f"DELETE FROM {table} WHERE book_id = ?", (book_id,))
    conn.execute("DELETE FROM books WHERE id = ? AND owner_user_id = ?", (book_id, user_id))
    conn.commit()
