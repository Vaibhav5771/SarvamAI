"use client";

import { useCallback, useEffect, useState } from "react";

import { useApi } from "@/lib/api";

import type { Upload } from "../library3d/scenes/InteriorScene/books";

type Listed = Upload & { own: boolean; on_shelf: boolean };
const RETRY = 4000;

/** The books this reader keeps on My Shelf: null until they are known. `refresh` asks again. */
export function useOwnBooks(inside: boolean) {
  const { apiFetch } = useApi();
  const [books, setBooks] = useState<Upload[] | null>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!inside) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      try {
        const res = await apiFetch("/books");
        if (!res.ok) throw new Error(`status ${res.status}`);
        const all = (await res.json()) as Listed[];
        if (!gone) setBooks(all.filter((b) => b.own && b.on_shelf));
      } catch {
        if (!gone) timer = setTimeout(ask, RETRY);
      }
    };
    void ask();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [apiFetch, inside, asked]);
  return { books, refresh: useCallback(() => setAsked((n) => n + 1), []) };
}
