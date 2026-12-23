"use client";

import { useCallback, useEffect, useState } from "react";

import type { Grounding } from "@/components/editorial/Editorial";
import { useApi } from "@/lib/api";

import { metaFor, type BookMeta } from "./bookMeta";

export type Progress = { last_page: number; max_page: number; updated_at: string };
export type Book = { book_id: number; title: string; source: string; n_pages: number; progress?: Progress | null };

export type Turn = {
  turn_id: number;
  ts: string;
  question: string;
  answer: string;
  grounding: Grounding;
  pages: number[];
  score: number | null;
  // Not returned by /history yet. Read defensively so the hero lights the
  // reader's own cited sentence the day the API starts sending them.
  cited_sentence?: string | null;
  turn_back?: string | null;
  replied?: boolean;
};

type Memory = { id: number; fact: string; confidence: number | null; page: number | null };

export type BookStats =
  | { state: "loading" }
  | { state: "failed" }
  | { state: "ok"; questions: number; capped: boolean; lastPage: number | null; understood: number };

export type ShelfBook = Book & { meta?: BookMeta; stats: BookStats };
export type Fact = { id: number; fact: string; page: number | null; book_id: number; title: string };

export type Hero =
  | { kind: "pending" }
  | { kind: "none" }
  | { kind: "first"; book: Book }
  | { kind: "bookmark"; book: Book; progress: Progress; page: { text: string } | null }
  | { kind: "returning"; book: Book; turn: Turn; page: { text: string } | null };

export type ShelfState =
  | { kind: "loading" }
  | { kind: "error"; reason: "session" | "network" | "server"; status?: number }
  | {
      kind: "ready";
      books: ShelfBook[];
      hero: Hero;
      facts: Fact[];
      anyTurns: boolean | null;
      partialFailure: boolean;
    };

const HISTORY_CAP = 100; // list_turns returns at most 100 rows

export function useShelf(): { state: ShelfState; retry: () => void } {
  const { apiFetch } = useApi();
  const [state, setState] = useState<ShelfState>({ kind: "loading" });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;

    /** Resolves to null on failure; a network error (TypeError) is retried twice. */
    async function settle<T>(call: () => Promise<T>): Promise<T | null> {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          return await call();
        } catch (err) {
          if (!(err instanceof TypeError) || cancelled) return null;
        }
      }
      return null;
    }

    async function getJson<T>(path: string): Promise<T> {
      const res = await apiFetch(path);
      if (!res.ok) throw new Error(`status ${res.status}`);
      return (await res.json()) as T;
    }

    async function load() {
      // 1. The books themselves: covers render as soon as these arrive.
      let books: Book[];
      try {
        const res = await apiFetch("/books");
        if (!res.ok) {
          if (cancelled) return;
          setState(
            res.status === 401 || res.status === 403
              ? { kind: "error", reason: "session", status: res.status }
              : { kind: "error", reason: "server", status: res.status },
          );
          return;
        }
        books = (await res.json()) as Book[];
      } catch {
        if (!cancelled) setState({ kind: "error", reason: "network" });
        return;
      }
      if (cancelled) return;

      const base = books.map((b) => ({ ...b, meta: metaFor(b.title) }));
      setState({
        kind: "ready",
        books: base.map((b) => ({ ...b, stats: { state: "loading" } })),
        hero: { kind: "pending" },
        facts: [],
        anyTurns: null,
        partialFailure: false,
      });

      // 2. Per book: what you asked and what you understood. One request at
      // a time, retrying network failures: bursts of concurrent requests to
      // the API have been seen failing at the connection level in the
      // browser while the same calls made one by one always succeed.
      const histories: (Turn[] | null)[] = [];
      const memories: (Memory[] | null)[] = [];
      for (const b of books) {
        histories.push(await settle(() => getJson<Turn[]>(`/books/${b.book_id}/history`)));
        memories.push(await settle(() => getJson<Memory[]>(`/books/${b.book_id}/memory`)));
        if (cancelled) return;
      }

      const shelfBooks: ShelfBook[] = base.map((b, i) => {
        const h = histories[i];
        const m = memories[i];
        if (!h || !m) return { ...b, stats: { state: "failed" } };
        return {
          ...b,
          stats: {
            state: "ok",
            questions: h.length,
            capped: h.length >= HISTORY_CAP,
            lastPage: h.find((t) => t.pages.length)?.pages[0] ?? null,
            understood: m.length,
          },
        };
      });
      const partialFailure = histories.some((h) => !h) || memories.some((m) => !m);

      // 3. The hero: the newest grounded turn, else the newest turn at all.
      const allTurns = histories.flatMap((h, i) => (h ?? []).map((turn) => ({ turn, book: books[i] })));
      const allHistoryOk = histories.every(Boolean);
      const anyTurns = allTurns.length > 0 ? true : allHistoryOk ? false : null;

      // The real bookmark: the book the reader most recently had open.
      const bookmarked = books
        .filter((b) => b.progress)
        .reduce<Book | null>((a, c) => (!a || c.progress!.updated_at > a.progress!.updated_at ? c : a), null);
      const newestTurnTs = allTurns.reduce((m, x) => (x.turn.ts > m ? x.turn.ts : m), "");

      let hero: Hero;
      if (bookmarked && bookmarked.progress!.updated_at > newestTurnTs) {
        let page: { text: string } | null = null;
        const p = bookmarked.progress!.last_page;
        try {
          const rows = await getJson<{ text: string }[]>(`/books/${bookmarked.book_id}/pages?from=${p}&to=${p}`);
          page = { text: rows[0]?.text ?? "" };
        } catch {
          page = null;
        }
        hero = { kind: "bookmark", book: bookmarked, progress: bookmarked.progress!, page };
      } else if (allTurns.length === 0) {
        const meditations = books.find((b) => b.title === "Meditations");
        hero = allHistoryOk && meditations ? { kind: "first", book: meditations } : { kind: "none" };
      } else {
        const newest = (xs: typeof allTurns) => xs.reduce((a, c) => (c.turn.ts > a.turn.ts ? c : a));
        const grounded = allTurns.filter((x) => x.turn.grounding === "from_book");
        const pick = newest(grounded.length ? grounded : allTurns);
        const p = pick.turn.pages[0];
        let page: { text: string } | null = null;
        if (p) {
          try {
            const rows = await getJson<{ text: string }[]>(`/books/${pick.book.book_id}/pages?from=${p}&to=${p}`);
            page = { text: rows[0]?.text ?? "" };
          } catch {
            page = null;
          }
        }
        hero = { kind: "returning", book: pick.book, turn: pick.turn, page };
      }
      if (cancelled) return;

      // 4. Newest five things understood. Memory ids are global, so id order is recency.
      const facts: Fact[] = memories
        .flatMap((m, i) => (m ?? []).map((row) => ({ id: row.id, fact: row.fact, page: row.page, book_id: books[i].book_id, title: books[i].title })))
        .sort((a, b) => b.id - a.id)
        .slice(0, 5);

      setState({ kind: "ready", books: shelfBooks, hero, facts, anyTurns, partialFailure });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, nonce]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setNonce((n) => n + 1);
  }, []);

  return { state, retry };
}
