"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { metaFor } from "@/components/shelf/bookMeta";
import { useApi } from "@/lib/api";

import type { Genre } from "../CameraController/hall";
import type { Book } from "../scenes/InteriorScene/books";
import { pageWidth } from "../scenes/InteriorScene/pull";
import { type BookRecord, frontPages, openingOf, pageSize, type Printed, textPages, TYPE } from "../scenes/OpenBookScene/bookPages";
import type { Marks } from "./BookActions";

type Stored = { book_id: number; title: string; source: string; n_pages: number; progress?: { last_page: number; max_page: number } | null };
type Text = { page_no: number; text: string };
type Note = { summary: string | null; published: string | null };

const CHUNK = 8; // stored pages fetched at a time
const AHEAD = 8; // printed pages kept ready past the open ones

const statusOf = ({ progress, n_pages }: Stored) => (!progress ? "Not started" : progress.max_page >= n_pages ? "Finished" : `On page ${progress.last_page} of ${n_pages}`);

/** Everything printed in the book in hand, from the library's own records, and the reader's marks on it.
    Its summary and date are written by the model each time a book is opened, and kept nowhere.
    Text is fetched a few pages at a time as the reader gets near it. */
export function useBookContent(genre: Genre, book: Book, turned: number) {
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
        const found = all.find((b) => b.title.toLowerCase() === book.title.toLowerCase()) ?? null;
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
      if (gone) return;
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

  const press = useMemo(() => {
    if (typeof document === "undefined") return null;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-literata").trim() || "serif";
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return null;
    const { width } = pageSize(book, pageWidth(book));
    return { family, width, measure: (t: string) => ((c.font = `${TYPE.weight} ${TYPE.size}px ${family}`), c.measureText(t).width) };
  }, [book]);
  useEffect(() => {
    let gone = false;
    if (press) void document.fonts.load(`${TYPE.weight} ${TYPE.size}px ${press.family}`).then(() => !gone && setReady(1), () => {});
    return () => {
      gone = true;
    };
  }, [press]);

  const record = useMemo((): BookRecord => {
    const meta = stored ? metaFor(stored.title) : undefined;
    const base = {
      title: book.title, author: meta?.author ?? book.author, genre: genre.label,
      published: note?.published ?? undefined, summary: note?.summary ?? undefined,
      missing: note === undefined ? "A few words about this book are being written…" : undefined,
    };
    if (stored === undefined) return { ...base, missing: base.missing ?? (unreachable ? "The library’s records can’t be reached just now. Put the book back and take it out again to try once more." : undefined) };
    if (!stored) return { ...base, textless: true, missing: base.missing ?? "No summary of this book could be written just now. You can still keep it on your shelf, or mark it as a favourite." };
    const opening = note === undefined ? undefined : openingOf(text); // the page changes once, not twice
    return {
      ...base,
      edition: meta?.edition,
      status: statusOf(stored),
      pages: stored.n_pages,
      source: stored.source === "gutenberg" ? "Project Gutenberg" : "Your upload",
      opening,
      missing: base.missing ?? (opening ? undefined : "No summary of this book could be written just now."),
    };
  }, [stored, unreachable, text, note, book, genre]);

  const pages = useMemo((): Printed[] => {
    if (!press) return [];
    void ready;
    const front = frontPages(record, press.width, press.measure);
    return [...front, ...textPages(record, text, !!stored && text.length < stored.n_pages, press.width, press.measure)];
  }, [press, record, stored, text, ready]);

  // Fetch on before the reader gets there.
  const near = !!stored && text.length > 0 && text.length < stored.n_pages && 2 * turned + AHEAD > pages.length;
  useEffect(() => {
    if (!near || !stored || asking.current) return;
    let gone = false;
    asking.current = true;
    const from = text.length + 1;
    json<Text[]>(`/books/${stored.book_id}/pages?from=${from}&to=${from + CHUNK - 1}`)
      .then((more) => !gone && setText((t) => (t.length === from - 1 ? [...t, ...more] : t)))
      .catch(() => {}) // the next turn asks again
      .finally(() => {
        asking.current = false;
      });
    return () => {
      gone = true;
    };
  }, [near, stored, text.length, turned, json]);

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

  return { pages, marks, mark, failed, href: stored ? `/read/${stored.book_id}` : null };
}
