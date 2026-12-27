"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { UploadHelpers } from "@/components/kokonutui/file-upload";
import { useApi } from "@/lib/api";

import { type BookForm, type Desk, deskFrom, problemOf, type Status } from "./state";

const EVERY = 700; // milliseconds between two looks at how far the reading is
const KEPT = "smriti:book-card"; // the reader's own changes to a card not saved yet

function keptFor(id: number): Partial<BookForm> | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null") as { id: number; form: Partial<BookForm> } | null;
    return kept?.id === id ? kept.form : null;
  } catch {
    return null; // written by something else
  }
}

/** One book on its way from the reader's PDF into the library. The API keeps it, so it is still on the desk after a refresh. */
export function useUpload(onChanged: () => void) {
  const { apiFetch, apiUpload } = useApi();
  const [desk, setDesk] = useState<Desk>({ at: "idle" });
  const changed = useRef(onChanged);
  useEffect(() => {
    changed.current = onChanged;
  });
  const settle = useCallback((status: Status) => setDesk(deskFrom(status, keptFor(status.book_id))), []);

  // A book left here on an earlier visit.
  useEffect(() => {
    let gone = false;
    apiFetch("/books/draft")
      .then(async (res) => {
        const left = res.ok ? ((await res.json()) as Status | null) : null;
        if (left && !gone) setDesk((now) => (now.at === "idle" ? deskFrom(left, keptFor(left.book_id)) : now));
      })
      .catch(() => {}); // the desk is simply empty
    return () => {
      gone = true;
    };
  }, [apiFetch]);

  const reading = desk.at === "reading" ? desk.id : null;
  useEffect(() => {
    if (reading === null) return;
    let timer: ReturnType<typeof setTimeout>;
    let gone = false;
    const look = async () => {
      try {
        const res = await apiFetch(`/books/${reading}/status`);
        if (gone) return;
        if (res.ok) settle((await res.json()) as Status);
        else if (res.status === 404) return setDesk({ at: "idle", problem: problemOf("interrupted") });
      } catch {
        // out of reach for a moment: look again
      }
      if (!gone) timer = setTimeout(look, EVERY);
    };
    timer = setTimeout(look, EVERY);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [apiFetch, reading, settle]);

  /** For Kokonut's FileUpload: it shows how far the file is, and what we throw. */
  const send = useCallback(
    async (file: File, { onProgress, signal }: UploadHelpers) => {
      let answer: Awaited<ReturnType<typeof apiUpload>>;
      try {
        answer = await apiUpload("/books/upload", file, (part) => onProgress(part * 100), signal);
      } catch {
        throw new Error("The library can’t be reached just now.");
      }
      const body = answer.body as { book_id?: number; n_pages?: number; detail?: unknown };
      if (answer.status !== 202 || !body.book_id) throw new Error(problemOf(body.detail));
      if (!signal.aborted) setDesk({ at: "reading", id: body.book_id, done: 0, pages: body.n_pages ?? 0 });
    },
    [apiUpload],
  );

  const write = useCallback(
    (change: Partial<BookForm>) =>
      setDesk((d) => {
        if (d.at !== "form") return d;
        const form = { ...d.form, ...change };
        localStorage.setItem(KEPT, JSON.stringify({ id: d.id, form }));
        return { ...d, form, problem: undefined };
      }),
    [],
  );

  const save = useCallback(async () => {
    if (desk.at !== "form" || desk.saving) return;
    setDesk({ ...desk, saving: true, problem: undefined });
    try {
      const res = await apiFetch(`/books/${desk.id}/form`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(desk.form) });
      const body = (await res.json()) as Status & { detail?: unknown };
      if (!res.ok) return setDesk({ ...desk, saving: false, problem: problemOf(body.detail) });
      const { on_shelf, audiobook, ...words } = desk.form;
      localStorage.removeItem(KEPT);
      setDesk({ at: "saved", book: { ...words, ...body.form, book_id: desk.id, n_pages: desk.pages }, on_shelf, audiobook });
      changed.current();
    } catch {
      setDesk({ ...desk, saving: false, problem: "That wasn’t saved. Try again in a moment." });
    }
  }, [apiFetch, desk]);

  /** Take the book off the desk again, or clear it after one was saved. */
  const clear = useCallback(() => {
    if (desk.at === "reading" || desk.at === "form") void apiFetch(`/books/${desk.id}`, { method: "DELETE" }).catch(() => {}); // the next one takes its place anyway
    localStorage.removeItem(KEPT);
    setDesk({ at: "idle" });
  }, [apiFetch, desk]);

  return { desk, send, write, save, clear };
}
