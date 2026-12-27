"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useApi } from "@/lib/api";

import { type Listening, Narrator, SILENCE } from "./narrator";

/** The voice, for as long as the component is there. It never outlives it. */
export function useNarrator() {
  const { apiFetch } = useApi();
  const [view, setView] = useState<Listening>(SILENCE);
  const [narrator] = useState(() => new Narrator(apiFetch, setView));
  useLayoutEffect(() => narrator.reach(apiFetch), [narrator, apiFetch]);
  useLayoutEffect(() => () => narrator.close(), [narrator]); // also when Next only hides the page
  return { narrator, view };
}

/** Counts down while `running`, then does it once. Seconds left, or null when it stands still. */
export function useCountdown(running: boolean, seconds: number, onDone: () => void): number | null {
  const [passed, setPassed] = useState(0);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    if (!running) return;
    let n = 0;
    const timer = setInterval(() => {
      setPassed(++n);
      if (n < seconds) return;
      clearInterval(timer);
      done.current();
    }, 1000);
    return () => {
      clearInterval(timer);
      setPassed(0);
    };
  }, [running, seconds]);
  return running ? Math.max(0, seconds - passed) : null;
}

const RESTS = 450; // milliseconds on a card before a few words about it are asked for: leafing through is free
const known = new Map<number, string | null>(); // while the page is open; the server never stores them

/** A few words about a book, written by Sarvam's model. undefined while they are on their way, null when there are none. */
export function useAbout(book: { id: number; title: string; author: string; genre: string; about?: string } | undefined): string | null | undefined {
  const { apiFetch } = useApi();
  const [, setTick] = useState(0);
  const ask = useCallback(
    async (b: NonNullable<typeof book>) => {
      try {
        const res = await apiFetch("/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: b.title, author: b.author, genre: b.genre }) });
        known.set(b.id, res.ok ? ((await res.json()) as { summary: string | null }).summary : null);
      } catch {
        known.set(b.id, null);
      }
      setTick((t) => t + 1);
    },
    [apiFetch],
  );
  useEffect(() => {
    if (!book || book.about !== undefined || known.has(book.id)) return;
    if (!book.author) {
      known.set(book.id, null); // nobody could say which book it is
      return;
    }
    const timer = setTimeout(() => void ask(book), RESTS);
    return () => clearTimeout(timer);
  }, [book, ask]);
  if (book?.about !== undefined) return book.about || null;
  return book ? (book.author ? known.get(book.id) : null) : null;
}
