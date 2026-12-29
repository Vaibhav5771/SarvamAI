"use client";

import { ArrowLeft, Headphones } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import StackedEmptyState from "@/components/kokonutui/stacked-empty-state";
import { MoreLanguages } from "@/components/MoreLanguages";
import { useApi } from "@/lib/api";
import { type LanguageCode, NARRATED } from "@/lib/languages";
import { useLanguage } from "@/lib/useLanguage";
import { cn } from "@/lib/utils";

import type { ToHear } from "../library3d/SceneManager/LibraryBackdrop";
import { screenIn } from "../library3d/scenes/AudiobookScene/screen";
import { useNarrator } from "./hooks";
import { Library } from "./Library";
import { type Audiobook, audiobooks, type Stored } from "./catalogue";
import { NowPlaying, type Voice } from "./NowPlaying";
import { keepPlace, type Part, partNear, placeOf } from "./recordings";
import { Segments } from "./Segments";
import { MAIN, TEXT } from "./styles";

const BUTTONS = NARRATED.slice(0, 3);
const DROP = "h-9 rounded-full border border-white/10 bg-white/6 px-3 text-[0.8125rem] text-muted-foreground outline-none transition-colors duration-[var(--duration-base)] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";
const KEPT = "smriti:listening";
type Kept = { rate: number; volume: number };
const PLACE_S = 5; // seconds between two notes of the place in a recording

/** What is on the tablet's screen in the picture. The screen is seen squarely, so these are plain controls laid
    exactly over it; AudiobookScene draws the tablet around them. */
export default function AudiobookTablet({ hue, leaving, hear }: { /** of this seat's glow; see DESKS */ hue: number; leaving: boolean; /** the book they came with: it is read out at once */ hear: ToHear | null }) {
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
  const [selected, setSelected] = useState(hear?.id ?? 0);
  const [open, setOpen] = useState(!!hear); // the player, rather than the library
  const [asking, setAsking] = useState(false);
  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/books");
      if (!res.ok) throw new Error(`status ${res.status}`);
      const list = audiobooks((await res.json()) as Stored[]);
      setBooks(list);
      setSelected((now) => (list.some((b) => b.id === now) ? now : (list[0]?.id ?? 0)));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [apiFetch]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- set once the answer is here
  useEffect(() => void load(), [load]);

  const { lang, choose } = useLanguage();
  const [{ rate, volume }, setKept] = useState<Kept>({ rate: 1, volume: 1 });
  useLayoutEffect(() => {
    try {
      // The server can't know these, so they are read once the page is in the browser.
      const kept = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Kept | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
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

  // Whole recordings are free and Sarvam's voice is not, so they come first wherever there is one. They are in English only.
  const [voice, setVoice] = useState<Voice>("people");
  const voiceIn = (code: LanguageCode, chosen = voice): Voice => (book?.recorded && code === "en-IN" ? chosen : "sarvam");
  const partsOf = (id: number) => async () => {
    const res = await apiFetch(`/books/${id}/recording`);
    if (!res.ok) throw new Error(`status ${res.status}`);
    return (await res.json()) as Part[];
  };
  /** Read out `book`: from a page, or a part of its recording; null is where they left it. */
  const listen = (to: number | null, code: LanguageCode = lang, by: Voice = voiceIn(code)) => {
    if (!book) return;
    if (by === "sarvam") return void narrator.open(book.id, to ?? book.page ?? 0, code);
    const { part, at } = placeOf(book.id);
    void narrator.openRecording(book.id, partsOf(book.id), to ?? part, to === null || to === part ? at : 0);
  };
  const changeVoice = (to: Voice) => {
    setVoice(to);
    if (view.page) listen(null, lang, voiceIn(lang, to));
  };
  const recording = view.page?.part !== undefined;
  const mark = Math.floor(view.at / PLACE_S) * PLACE_S;
  const partNo = view.page?.page_no;
  const done = view.status === "ended" && view.page?.next;
  useEffect(() => {
    if (recording && partNo && selected) keepPlace(selected, done ? { part: done, at: 0 } : { part: partNo, at: mark });
    // Choosing another book silences this one first.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording, partNo, mark, done]);

  // The place in the book is the reader's one bookmark, whether they read or listen.
  // A recording has its own parts, so it leaves the bookmark alone.
  const heard = recording ? undefined : view.page?.page_no;
  useEffect(() => {
    if (!heard || !selected) return;
    void apiFetch(`/books/${selected}/progress`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page: heard }) }).catch(() => undefined);
    // Only a new page moves it: choosing another book silences this one first.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heard]);

  const speakIn = (code: LanguageCode) => {
    choose(code);
    if (open && !asking) readIn(code);
  };
  /** What is being read out, or on its way, in another language. The parts of a recording are not our pages. */
  const readIn = (code: LanguageCode) => {
    const now = narrator.reading;
    if (now) listen(now.recorded || voiceIn(code) === "people" ? null : now.page, code);
  };
  /** Back from a question. They may have chosen another language while they asked. */
  const resume = () => (narrator.reading && narrator.reading.lang !== lang ? readIn(lang) : narrator.resume());
  const play = () => {
    if (!book) return;
    setOpen(true);
    listen(null);
  };
  // They asked for this page beside the book, so it needs no second click. The pages after it are asked for as ever.
  const begun = useRef(false);
  useEffect(() => {
    if (!hear || begun.current || leaving || book?.id !== hear.id) return;
    begun.current = true;
    const { page } = hear;
    // A recording doesn't know our pages, but it knows how far into the book they are.
    if (page !== null && voiceIn(lang) === "people") void narrator.openRecording(book.id, partsOf(book.id), (parts) => partNear(parts, (page - book.begins) / Math.max(1, book.pages - book.begins)));
    else listen(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `listen` is new each time, and this happens once
  }, [hear, leaving, book, narrator, lang]);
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
    begun.current = true; // also before the books are here: the one they came with is not read out behind the library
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
          <span aria-hidden className="tablet-glow absolute inset-0" style={{ filter: `hue-rotate(${hue}deg)` }} />
          <span aria-hidden className="absolute inset-0 opacity-55 transition-[background-color] duration-700" style={{ backgroundColor: book?.cloth ?? "transparent", maskImage: "radial-gradient(48% 62% at 30% 56%, black, transparent)" }} />
          <div className="relative flex min-h-0 flex-1 flex-col">
            <header className="flex h-15 shrink-0 items-center gap-2 px-5">
              {open ? (
                <button type="button" onClick={toLibrary} className={cn(TEXT, "-ml-3")}>
                  <ArrowLeft aria-hidden className="size-4.5" />
                  All audiobooks
                </button>
              ) : (
                <h1 className="flex min-w-0 items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight whitespace-nowrap">
                  <Headphones aria-hidden className="size-4.5 shrink-0" />
                  <span>
                    <span className="@max-lg:sr-only">Smriti </span>Audiobooks
                  </span>
                </h1>
              )}
              <Segments
                label="Narrated in"
                options={BUTTONS.map(({ code, label, name }) => ({ value: code, label, name, className: code !== "en-IN" ? "font-indic" : undefined }))}
                value={lang}
                onChange={speakIn}
                className="ml-auto @max-xl:hidden"
              />
              <MoreLanguages value={lang} onChoose={speakIn} className={cn(DROP, "data-[chosen=true]:border-transparent data-[chosen=true]:bg-primary data-[chosen=true]:text-primary-foreground @max-xl:hidden")} />
              {/* no room for a row of them */}
              <MoreLanguages value={lang} onChoose={speakIn} languages={NARRATED} className={cn(DROP, "ml-auto text-foreground @xl:hidden")} />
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
              <StackedEmptyState icon={Headphones} title="Nothing to listen to yet" description="Bring a book to the front desk and tick Audiobooks, and it will be here." actions={null} className="empty-shelf m-auto" />
            ) : open ? (
              <NowPlaying key={book.id} book={book} narrator={narrator} view={view} lang={lang} voice={voiceIn(lang)} onVoice={changeVoice} onOpen={listen} rate={rate} volume={volume} onRate={(rate) => keep({ rate })} onVolume={(volume) => keep({ volume })} asking={asking} onAsking={setAsking} onResume={resume} onBook={books.length > 1 ? toBook : null} />
            ) : (
              <Library books={books} selected={selected} onSelect={setSelected} onPlay={play} />
            )}
          </div>
        </section>
      )}
    </div>
  );
}
