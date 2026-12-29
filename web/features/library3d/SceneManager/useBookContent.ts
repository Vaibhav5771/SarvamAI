"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useApi } from "@/lib/api";

import type { Genre } from "../CameraController/hall";
import { metaFor } from "../data/bookMeta";
import hall from "../data/interior.json" with { type: "json" };
import type { Book } from "../scenes/InteriorScene/books";
import { pageWidth } from "../scenes/InteriorScene/pull";
import { type BookRecord, frontPages, markOf, openingOf, pageSize, type Printed, linesOf, textPages, TYPE, withMarks } from "../scenes/OpenBookScene/bookPages";
import type { Marks } from "./BookActions";

type Stored = { book_id: number; own?: boolean; /** false: kept on their shelf only */ audiobook?: boolean; title: string; source: string; /** only of the library's own beyond the first four; the others are in bookMeta */ author?: string | null; edition?: string | null; /** the stored page the book itself begins on */ begins?: number; n_pages: number; progress?: { last_page: number; max_page: number } | null };
type Text = { page_no: number; text: string };
/** A sentence an answer rests on: exact offsets into a stored page. */
export type Quote = { page_no: number; start: number; end: number; active: boolean };
type Note = { summary: string | null; published: string | null };

const CHUNK = 8; // stored pages fetched at a time
const AHEAD = 8; // printed pages kept ready past the open ones
const RETRY_MS = 2000;
const BUSY_MS = 8; // the most a frame is held up

const AWAY = "The library’s records can’t be reached just now. Put the book back and take it out again to try once more.";
const genreName = (id: string) => hall.genres.find((g) => g.id === id)?.label ?? "Your books";

const statusOf = ({ progress, n_pages }: Stored) => (!progress ? "Not started" : progress.max_page >= n_pages ? "Finished" : `On page ${progress.last_page} of ${n_pages}`);

/** Everything printed in the book in hand, from the library's own records, and the reader's marks on it.
    Its summary and date are written by the model each time a book is opened, and kept nowhere.
    Text is fetched a few pages at a time as the reader gets near it, and all of it once they are `reading`: where a page
    falls depends on everything before it, and an answer may turn the book anywhere. */
export function useBookContent(genre: Genre, book: Book, turned: number, reading: boolean, quotes: Quote[]) {
  const { apiFetch } = useApi();
  // undefined while asking, null when Smriti has no text of it
  const [stored, setStored] = useState<Stored | null | undefined>(undefined);
  const [unreachable, setUnreachable] = useState(false);
  const [text, setText] = useState<Text[]>([]);
  // undefined while it is being written, null when there is none to be had
  const [note, setNote] = useState<Note | null | undefined>(undefined);
  const [marks, setMarks] = useState<Marks | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [ready, setReady] = useState(0); // counts up when the typeface is here, as line breaks depend on it
  const asking = useRef(false);
  const [tries, setTries] = useState(0);

  const json = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const res = await apiFetch(path, init);
      if (!res.ok) throw new Error(`status ${res.status}`);
      return (await res.json()) as T;
    },
    [apiFetch],
  );

  // One request after another: the API has been seen dropping bursts (see useShelf).
  useEffect(() => {
    let gone = false;
    void (async () => {
      try {
        const all = await json<Stored[]>("/books");
        // A reader's own book may well be called like one of the library's.
        const found = all.find((b) => (book.own ? b.book_id === book.own.book_id : !b.own && b.title.toLowerCase() === book.title.toLowerCase())) ?? null;
        const first = found ? await json<Text[]>(`/books/${found.book_id}/pages?from=1&to=${CHUNK}`) : [];
        if (gone) return;
        setStored(found);
        setText(first);
      } catch {
        if (!gone) setUnreachable(true);
      }
      try {
        const kept = await json<(Marks & { title: string; author: string })[]>("/kept");
        const own = kept.find((k) => k.title === book.title && k.author === book.author);
        if (!gone) setMarks({ on_shelf: !!own?.on_shelf, favourite: !!own?.favourite });
      } catch {
        // the marks stay unknown, and their buttons shut
      }
      if (gone || book.own) return; // on its card stands what it is about
      try {
        const body = JSON.stringify({ title: book.title, author: book.author, genre: genre.label });
        const written = await json<Note>("/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        if (!gone) setNote(written.summary ? written : null);
      } catch {
        if (!gone) setNote(null);
      }
    })();
    return () => {
      gone = true;
    };
  }, [json, book, genre]);

  // Another typeface is another set of widths, so everything is measured again once the right one is here.
  const press = useMemo(() => {
    void ready;
    if (typeof document === "undefined") return null;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-literata").trim() || "serif";
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return null;
    const { width } = pageSize(book, pageWidth(book));
    // Remembered: a whole book has a hundred thousand words, but few different ones.
    const known = new Map<string, number>();
    const measure = (t: string) => {
      let wide = known.get(t);
      if (wide === undefined) known.set(t, (wide = ((c.font = `${TYPE.weight} ${TYPE.size}px ${family}`), c.measureText(t).width)));
      return wide;
    };
    return { family, width, measure };
  }, [book, ready]);
  useEffect(() => {
    let gone = false;
    if (press) void document.fonts.load(`${TYPE.weight} ${TYPE.size}px ${press.family}`).then(() => !gone && setReady(1), () => {});
    return () => {
      gone = true;
    };
  }, [press]);

  const record = useMemo((): BookRecord => {
    if (book.own) {
      const { title, author, genre, about } = book.own;
      const own = { title, author, genre: genreName(genre), summary: about || undefined, mine: true };
      if (!stored) return { ...own, missing: unreachable ? AWAY : undefined };
      return { ...own, status: statusOf(stored), pages: stored.n_pages, source: "Your PDF", opening: openingOf(text) };
    }
    const meta = stored ? metaFor(stored.title) : undefined;
    const base = {
      title: book.title, author: stored?.author ?? meta?.author ?? book.author, genre: genre.label,
      published: note?.published ?? undefined, summary: note?.summary ?? undefined,
      missing: note === undefined ? "A few words about this book are being written…" : undefined,
    };
    if (stored === undefined) return { ...base, missing: base.missing ?? (unreachable ? AWAY : undefined) };
    if (!stored) return { ...base, textless: true, missing: base.missing ?? "No summary of this book could be written just now. You can still keep it on your shelf, or mark it as a favourite." };
    const opening = note === undefined ? undefined : openingOf(text); // the page changes once, not twice
    return {
      ...base,
      edition: stored.edition ?? meta?.edition,
      status: statusOf(stored),
      pages: stored.n_pages,
      source: "Project Gutenberg",
      opening,
      missing: base.missing ?? (opening ? undefined : "No summary of this book could be written just now."),
    };
  }, [stored, unreachable, text, note, book, genre]);

  // Setting a whole book takes a moment, so it isn't done again when only the notes in front change.
  const body = useMemo((): Printed[] => {
    if (!press || !stored) return [];
    const running = { title: book.title, author: (book.own ? undefined : (stored.author ?? metaFor(book.title)?.author)) ?? book.author, genre: genre.label };
    return textPages(running, text, text.length < stored.n_pages, press.width, press.measure);
  }, [press, stored, text, book, genre]);
  const pages = useMemo((): Printed[] => {
    if (!press) return [];
    const marks = quotes.flatMap((q) => {
      const from = text[q.page_no - 1];
      return from ? [markOf(q.page_no, from.text, q.start, q.end, q.active)] : [];
    });
    return [...frontPages(record, press.width, press.measure), ...withMarks(body, marks)];
  }, [press, record, body, text, quotes]);

  // Fetch on before the reader gets there.
  const whole = !!stored && text.length >= stored.n_pages;
  const near = !!stored && text.length > 0 && !whole && (reading || 2 * turned + AHEAD > pages.length);
  useEffect(() => {
    if (!near || !stored || !press || asking.current) return;
    asking.current = true;
    const from = text.length + 1;
    // An answer is taken whatever has been drawn since: one thrown away here would not be asked for again.
    json<Text[]>(`/books/${stored.book_id}/pages?from=${from}&to=${reading ? stored.n_pages : from + CHUNK - 1}`)
      .then(async (more) => {
        // Set in lines a little at a time, between frames: the book in the picture goes on moving.
        let since = performance.now();
        for (const page of more) {
          linesOf(page, press.width, press.measure);
          if (performance.now() - since < BUSY_MS) continue;
          await new Promise((r) => setTimeout(r));
          since = performance.now();
        }
        return more;
      })
      .then((more) => setText((t) => (t.length === from - 1 ? [...t, ...more] : t)))
      .catch(() => void setTimeout(() => setTries((n) => n + 1), RETRY_MS))
      .finally(() => {
        asking.current = false;
      });
  }, [near, stored, text.length, turned, reading, tries, press, json]);

  const mark = useCallback(
    async (next: Marks) => {
      const before = marks;
      setMarks(next);
      setFailed(null);
      try {
        await json("/kept", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: book.title, author: book.author, ...next }) });
      } catch {
        setMarks(before);
        setFailed("That wasn’t saved. Try again in a moment.");
      }
    },
    [json, marks, book],
  );

  return { pages, whole, marks, mark, failed, stored: stored ?? null };
}
