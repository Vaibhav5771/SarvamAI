"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { Citation } from "@/components/answer/AnswerCard";
import { unlock } from "@/features/audiobooks/unlock";
import { useApi } from "@/lib/api";

import type { Genre } from "../CameraController/hall";
import type { Book } from "../scenes/InteriorScene/books";
import { printedAt, startsAt, wordsOf } from "../scenes/OpenBookScene/bookPages";
import { BookActions } from "./BookActions";
import type { OpenBook } from "./BookControls";
import { ReadingPanel } from "./ReadingPanel";
import { type Quote, useBookContent } from "./useBookContent";

type Props = {
  genre: Genre;
  book: Book;
  onPutBack: () => void;
  onRemoved: () => void;
} & OpenBook;

/** The words of the open book. Readers see them printed on its pages, in the picture; here they are fetched, handed to
    the picture, and said again for a screen reader. Beside it are the actions, and once the reader settles down to
    read, by asking to or by turning into the text, Smriti takes their place. */
export function BookDetails({ genre, book, turned, focus, onPages, onStep, onGo, onReading, onHear, onPutBack, onRemoved }: Props) {
  const { apiFetch } = useApi();
  const [reading, setReading] = useState(false);
  const [cited, setCited] = useState<{ citations: Citation[]; active: number }>({ citations: [], active: 0 });
  // Where the book should open. It waits until the whole text is here, as only then a page's place is known.
  const [aim, setAim] = useState<{ page: number; quote: boolean; /** the book itself begins there, after contents and introductions */ start?: boolean } | null>(null);
  const reached = useRef<typeof aim>(null);
  const quotes = useMemo(
    () => cited.citations.flatMap((c, i): Quote[] => (c.page_no !== null && c.start !== null && c.end !== null ? [{ page_no: c.page_no, start: c.start, end: c.end, active: i === cited.active }] : [])),
    [cited],
  );
  const { pages, whole, marks, mark, failed, stored } = useBookContent(genre, book, turned, reading, quotes);
  useLayoutEffect(() => onPages(pages), [pages, onPages]);

  const [left, right] = [turned > 0 ? pages[2 * turned - 1] : undefined, pages[2 * turned]];
  const seen = turned === 0 ? [] : focus < 0 ? [left] : focus > 0 ? [right] : [left, right];
  const text = seen.flatMap((p) => (p?.kind === "text" ? [p] : []));
  if (!reading && stored && text.length) setReading(true);

  useLayoutEffect(() => {
    onReading(reading);
    return () => onReading(false);
  }, [reading, onReading]);

  useEffect(() => {
    if (!aim || !whole || reached.current === aim) return;
    reached.current = aim;
    const lit = aim.quote ? pages.findIndex((p) => p.kind === "text" && p.marks?.some((m) => m.active)) : -1;
    onGo(lit >= 0 ? lit : aim.start ? startsAt(pages, aim.page) : printedAt(pages, aim.page));
  }, [aim, whole, pages, onGo]);

  // The bookmark. Leafing through the first pages of a book half read doesn't move it back.
  const atPage = text[0]?.lines[0].no ?? null;
  const atEnd = whole && text.length > 0 && text[text.length - 1] === pages[pages.length - 1];
  const bookmark = atEnd ? stored!.n_pages : atPage;
  const free = aim !== null || (bookmark ?? 0) >= (stored?.progress?.last_page ?? 0);
  const id = stored?.book_id;
  useEffect(() => {
    if (!id || !bookmark || !free) return;
    const timer = setTimeout(() => {
      const body = JSON.stringify({ page: bookmark });
      void apiFetch(`/books/${id}/progress`, { method: "PUT", headers: { "Content-Type": "application/json" }, body }).catch(() => undefined);
    }, 800);
    return () => clearTimeout(timer);
  }, [apiFetch, id, bookmark, free]);

  // The arrows turn pages while a book is open. Taken on the way down, before the hall's own camera hears them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const way = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
      if (!way || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, [role=dialog], [role=menu]")) return;
      e.preventDefault();
      onStep(way as 1 | -1);
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [onStep]);

  const self = useRef<HTMLElement>(null);
  useEffect(() => self.current?.focus({ preventScroll: true }), []);

  const onQuotes = useCallback((citations: Citation[], active: number, turn: boolean) => {
    setCited({ citations, active });
    const page = citations[active]?.page_no;
    if (turn && page) setAim({ page, quote: true });
  }, []);

  const [stuck, setStuck] = useState(false);
  const own = book.own;
  const remove = own && (async () => {
    setStuck(false);
    try {
      const res = await apiFetch(`/books/${own.book_id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`status ${res.status}`); // 404: gone already, by another window
      onRemoved();
    } catch {
      setStuck(true);
    }
  });

  const shared = {
    marks,
    failed: stuck ? "It couldn’t be removed. Try again in a moment." : failed,
    back: turned > 0,
    on: pages.length > 2 * turned + 1 || focus < 0,
    onStep,
    onMark: mark,
    onClose: onPutBack,
    // From the page they are at; before the text, from where they left off.
    onHear:
      stored && stored.n_pages > 0 && stored.audiobook !== false
        ? () => {
            unlock();
            onHear({ id: stored.book_id, page: atPage });
          }
        : undefined,
  };
  return (
    <section ref={self} tabIndex={-1} aria-label={`${book.title}, open`} className="outline-none">
      <div aria-live="polite" className="sr-only">
        {seen.map((p, i) => p && <p key={i}>{wordsOf(p)}</p>)}
      </div>
      {reading && stored ? (
        <ReadingPanel bookId={stored.book_id} atPage={atPage} onQuotes={onQuotes} onJump={(page) => setAim({ page, quote: true })} {...shared} />
      ) : (
        <BookActions
          readable={!!stored}
          onRemove={remove}
          onRead={() => {
            setReading(true);
            const [left, begins] = [stored?.progress?.last_page ?? 0, stored?.begins ?? 1];
            setAim(left > begins ? { page: left, quote: false } : { page: begins, quote: false, start: true });
          }}
          {...shared}
        />
      )}
    </section>
  );
}
