"use client";

import { ArrowLeft, Headphones } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useApi } from "@/lib/api";
import { cn } from "@/lib/utils";

import { LANGUAGES } from "../assistant/useCall";
import { screenIn } from "../library3d/scenes/AudiobookScene/screen";
import { useNarrator } from "./hooks";
import { Library } from "./Library";
import { type Audiobook, audiobooks, type Stored } from "./catalogue";
import { NowPlaying } from "./NowPlaying";
import { MAIN, TEXT } from "./styles";

const SPOKEN = [...LANGUAGES].sort((a, b) => a.name.localeCompare(b.name)); // English, the books' own, comes first
const KEPT = "smriti:listening";
const KEPT_LANGUAGE = "smriti:language"; // the one the call uses too
type Kept = { rate: number; volume: number };

/** What is on the tablet's screen in the picture. The screen is seen squarely, so these are plain controls laid
    exactly over it; AudiobookScene draws the tablet around them. */
export default function AudiobookTablet({ leaving, onLeave }: { leaving: boolean; onLeave: () => void }) {
  const { apiFetch } = useApi();
  const { narrator, view } = useNarrator();
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const el = frame.current!;
    const watch = new ResizeObserver(() => setSize(screenIn(el.clientWidth, el.clientHeight)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const [books, setBooks] = useState<Audiobook[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(0);
  const [open, setOpen] = useState(false); // the player, rather than the library
  const [asking, setAsking] = useState(false);
  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/books");
      if (!res.ok) throw new Error(`status ${res.status}`);
      const list = audiobooks((await res.json()) as Stored[]);
      setBooks(list);
      setSelected((now) => now || (list[0]?.id ?? 0));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [apiFetch]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- set once the answer is here
  useEffect(() => void load(), [load]);

  const [lang, setLang] = useState("en-IN");
  const [{ rate, volume }, setKept] = useState<Kept>({ rate: 1, volume: 1 });
  useLayoutEffect(() => {
    const known = localStorage.getItem(KEPT_LANGUAGE);
    // The server can't know these, so they are read once the page is in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (LANGUAGES.some((l) => l.code === known)) setLang(known!);
    try {
      const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Kept | null;
      if (kept && kept.rate >= 0.5 && kept.rate <= 2 && kept.volume >= 0 && kept.volume <= 1) setKept(kept);
    } catch {
      // written by something else: the usual speed and volume will do
    }
  }, []);
  useEffect(() => {
    narrator.setRate(rate);
    narrator.setVolume(volume);
  }, [narrator, rate, volume]);
  const keep = (change: Partial<Kept>) => {
    const next = { rate, volume, ...change };
    setKept(next);
    localStorage.setItem(KEPT, JSON.stringify(next));
  };

  // Silence the moment the headphones come off.
  useLayoutEffect(() => {
    if (leaving) narrator.close();
  }, [leaving, narrator]);

  const book = books?.find((b) => b.id === selected);

  // The place in the book is the reader's one bookmark, whether they read or listen.
  const heard = view.page?.page_no;
  useEffect(() => {
    if (!heard || !selected) return;
    void apiFetch(`/books/${selected}/progress`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page: heard }) }).catch(() => undefined);
    // Only a new page moves it: choosing another book silences this one first.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heard]);

  const speakIn = (code: string) => {
    setLang(code);
    localStorage.setItem(KEPT_LANGUAGE, code);
    if (view.page && open && !asking) void narrator.open(selected, view.page.page_no, code);
  };
  const play = () => {
    if (!book) return;
    setOpen(true);
    void narrator.open(book.id, book.page ?? 0, lang);
  };
  /** Silence, with the place kept for its card. */
  const putAway = () => {
    if (books && heard) setBooks(books.map((b) => (b.id === selected ? { ...b, page: heard } : b)));
    narrator.close();
    setAsking(false);
  };
  const toBook = (way: 1 | -1) => {
    if (!books) return;
    putAway(); // it waits for Play: going past a book costs nothing
    setSelected(books[(books.findIndex((b) => b.id === selected) + way + books.length) % books.length].id);
  };
  const toLibrary = () => {
    putAway();
    setOpen(false);
  };

  const self = useRef<HTMLElement>(null);
  useEffect(() => self.current?.focus({ preventScroll: true }), []);

  return (
    <div ref={frame} className={cn("pointer-events-none fixed inset-x-0 top-0 grid h-lvh place-items-center transition-opacity duration-500", leaving && "opacity-0")}>
      {size && (
        <section
          ref={self}
          tabIndex={-1}
          inert={leaving}
          aria-label="Smriti Audiobooks"
          style={{ width: size.width, height: size.height, borderRadius: Math.min(size.width, size.height) * 0.03 }}
          className="pointer-events-auto relative flex animate-in flex-col overflow-hidden bg-(--tablet) text-foreground scheme-dark duration-700 outline-none @container fade-in-0 motion-reduce:animate-none"
        >
          <span aria-hidden className="tablet-glow absolute inset-0" />
          <span aria-hidden className="absolute inset-0 opacity-55 transition-[background-color] duration-700" style={{ backgroundColor: book?.cloth ?? "transparent", maskImage: "radial-gradient(48% 62% at 30% 56%, black, transparent)" }} />
          <div className="relative flex min-h-0 flex-1 flex-col">
            <header className="flex h-15 shrink-0 items-center gap-2 px-5">
              {open ? (
                <button type="button" onClick={toLibrary} className={cn(TEXT, "-ml-3")}>
                  <ArrowLeft aria-hidden className="size-4.5" />
                  Library
                </button>
              ) : (
                <h1 className="flex min-w-0 items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight whitespace-nowrap">
                  <Headphones aria-hidden className="size-4.5 shrink-0" />
                  <span>
                    <span className="@max-lg:sr-only">Smriti </span>Audiobooks
                  </span>
                </h1>
              )}
              <div role="group" aria-label="Narrated in" className="ml-auto flex rounded-full border border-white/10 bg-white/7 p-0.5">
                {SPOKEN.map(({ code, label, name }) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={lang === code}
                    aria-label={name}
                    onClick={() => code !== lang && speakIn(code)}
                    className={cn("h-8 cursor-pointer rounded-full px-2.5 text-[0.8125rem] text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-foreground/16 aria-pressed:text-foreground", code !== "en-IN" && "font-indic")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </header>
            {failed ? (
              <div role="alert" className="m-auto grid justify-items-center gap-4 px-6 text-center">
                <p className="font-serif text-xl">The library’s records can’t be reached just now.</p>
                <button type="button" onClick={() => void load()} className={MAIN}>
                  Try again
                </button>
              </div>
            ) : !books ? (
              <p role="status" className="m-auto text-sm text-muted-foreground">
                Fetching the audiobooks…
              </p>
            ) : !book ? (
              <p className="m-auto px-6 text-center text-sm text-muted-foreground">There is no book to listen to yet.</p>
            ) : open ? (
              <NowPlaying key={book.id} book={book} narrator={narrator} view={view} lang={lang} rate={rate} volume={volume} onRate={(rate) => keep({ rate })} onVolume={(volume) => keep({ volume })} asking={asking} onAsking={setAsking} onBook={books.length > 1 ? toBook : null} />
            ) : (
              <Library books={books} selected={selected} onSelect={setSelected} onPlay={play} />
            )}
          </div>
        </section>
      )}
      <div className="absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom),calc(100lvh-100dvh+0.75rem))] flex justify-center">
        <button type="button" onClick={onLeave} disabled={leaving} className="pointer-events-auto inline-flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-background/70 px-5 text-sm backdrop-blur-sm transition-colors outline-none hover:bg-background/90 focus-visible:ring-2 focus-visible:ring-ring">
          <Headphones aria-hidden className="size-4" />
          Take off the headphones
        </button>
      </div>
    </div>
  );
}
