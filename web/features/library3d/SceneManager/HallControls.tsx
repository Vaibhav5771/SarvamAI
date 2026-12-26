"use client";

import { ArrowLeft, Headphones } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef } from "react";

import { AccountMenu } from "@/components/editorial/AccountMenu";
import { Wordmark } from "@/components/editorial/Editorial";
import { PILL } from "@/components/editorial/pill";
import { cn } from "@/lib/utils";

import type { Listening } from "../CameraController/InteriorCamera";
import hall from "../data/interior.json" with { type: "json" };
import { DESK } from "../scenes/AudiobookScene/screen";
import type { OpenBook } from "./BookControls";

/* The lists of books are of no use at the login page, so they come when a door opens. */
const BookControls = dynamic(() => import("./BookControls"), { ssr: false });
const AudiobookTablet = dynamic(() => import("@/features/audiobooks/AudiobookTablet"), { ssr: false });

type Props = {
  state: "loading" | "ready" | "failed";
  /** the cabinet the reader chose last; null is the view over the library */
  at: string | null;
  /** which of its doors is open, counted from the left; null while all are shut */
  door: number | null;
  arrived: boolean;
  hint: boolean;
  /** they stand before the open door and may take a book */
  reading: boolean;
  /** the book in their hands, by its id in books.ts */
  book: number | null;
  /** at the listening desk: what they do there, putting the headphones on, and taking them off */
  listening: Listening;
  onListen: () => void;
  onLeave: () => void;
  onHover: (id: string | null) => void;
  onChoose: (id: string | null) => void;
  onOpen: (door: number) => void;
  onPoint: (book: number | null) => void;
  onPick: (book: number) => void;
  onPutBack: () => void;
  /** they are reading the book in their hands: the hall steps back */
  atBook: boolean;
  open: OpenBook;
};

/** What lies over the hall. Every cabinet in the picture is also a button in the bar, so the
    hall can be used without a pointer or without seeing it. */
export function HallControls({ state, at, door, arrived, hint, reading, book, listening, onListen, onLeave, onHover, onChoose, onOpen, onPoint, onPick, onPutBack, atBook, open }: Props) {
  const genre = hall.genres.find((g) => g.id === at);
  const atDesk = at === DESK;
  const label = atDesk ? "Audiobooks" : genre?.label;
  const genres = useRef<HTMLUListElement>(null);

  // The button that leads back goes away with its use, so the keyboard returns to the genre left behind.
  const goBack = useCallback(() => {
    genres.current?.querySelector<HTMLElement>("[aria-current]")?.focus({ preventScroll: true });
    onChoose(null);
  }, [onChoose]);

  useEffect(() => {
    if (at === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (listening) onLeave();
      else if (book !== null) onPutBack(); // first the book, then the way back
      else goBack();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [at, book, listening, goBack, onLeave, onPutBack]);

  return (
    <main className="dark pointer-events-none fixed inset-0 z-20 flex animate-in flex-col justify-between overflow-hidden text-foreground duration-700 select-none fade-in-0 motion-reduce:animate-none">
      <h1 className="sr-only">The reading hall</h1>
      <header className="relative z-10 flex items-center justify-between gap-4 bg-linear-to-b from-background/60 to-transparent px-5 pt-4 pb-10 xs:px-7">
        <Wordmark />
        <div className="flex items-center gap-3 [&>*]:pointer-events-auto">
          <AccountMenu />
        </div>
      </header>

      {state === "loading" && <p className="animate-in text-center font-serif text-lg text-muted-foreground delay-700 duration-500 fill-mode-both fade-in-0">Opening the reading hall…</p>}
      {state === "failed" && (
        <div role="alert" className="grid justify-items-center gap-4 px-6 text-center">
          <p className="font-serif text-2xl">The reading hall couldn’t open on this device.</p>
          <button type="button" onClick={() => location.reload()} className={PILL}>
            Try again
          </button>
        </div>
      )}

      {(listening === "on" || listening === "out") && <AudiobookTablet leaving={listening === "out"} onLeave={onLeave} />}

      <div hidden={!!listening} className="flex flex-col items-center gap-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {state === "ready" && (
          <>
            <p role="status" className="sr-only">
              {atDesk ? (arrived ? "You are at the listening desk." : "Walking to the listening desk.") : label ? (arrived ? `You are at the ${label} cabinet. ${door === null ? "Its doors are shut." : `Door ${door + 1} of ${genre?.bays} is open.`}` : `Walking to ${label}.`) : arrived ? "You are in the library." : "Walking back to the library."}
            </p>
            {hint && <p className="rounded-full bg-background/50 px-4 py-1.5 text-sm backdrop-blur-sm">Drag to look around, or choose a cabinet</p>}
            {atDesk && arrived && (
              <button type="button" onClick={onListen} className={cn(PILL, "animate-in gap-2.5 bg-primary px-5 text-primary-foreground duration-300 fade-in-0 hover:bg-primary/90 motion-reduce:animate-none")}>
                <Headphones aria-hidden className="size-4" />
                Put on the headphones
              </button>
            )}
            {genre && arrived && door === null && <p className="rounded-full bg-background/50 px-4 py-1.5 text-sm backdrop-blur-sm">Click a door to see its books</p>}
            {/* The doors in the picture need a pointer; these are the same doors for the keyboard, seen only when reached with it. */}
            {genre && arrived && (
              <div role="group" aria-label={`Doors of the ${label} cabinet`} className="flex gap-2 not-focus-within:sr-only">
                {Array.from({ length: genre.bays }, (_, i) => (
                  <button key={i} type="button" aria-pressed={door === i} onClick={() => onOpen(i)} className={cn(PILL, "aria-pressed:bg-primary aria-pressed:text-primary-foreground")}>
                    Open door {i + 1}
                  </button>
                ))}
              </div>
            )}
            {genre && door !== null && reading && <BookControls key={`${genre.id}-${door}`} genre={genre} door={door} book={book} onPoint={onPoint} onPick={onPick} onPutBack={onPutBack} {...open} />}
            {label && !atBook && (
              <button type="button" onClick={goBack} className={cn(PILL, "animate-in gap-2 md:absolute md:top-20 md:left-7 duration-300 fade-in-0 motion-reduce:animate-none")}>
                <ArrowLeft aria-hidden className="size-4" />
                Back to Library
              </button>
            )}
            <nav aria-label="Genres" hidden={atBook} className="pointer-events-auto max-w-full overflow-x-auto px-4 [scrollbar-width:none]">
              <ul ref={genres} className="flex w-max gap-2 p-1">
                <li>
                  <button
                    type="button"
                    aria-current={atDesk ? "location" : undefined}
                    onClick={() => onChoose(DESK)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && onHover(DESK)}
                    onPointerLeave={() => onHover(null)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover(DESK)}
                    onBlur={() => onHover(null)}
                    className={cn(PILL, "gap-2 aria-[current]:bg-primary aria-[current]:text-primary-foreground")}
                  >
                    <Headphones aria-hidden className="size-4" />
                    Audiobooks
                  </button>
                </li>
                {hall.genres.map(({ id, label }) => (
                  <li key={id}>
                    <button
                      type="button"
                      aria-current={id === at ? "location" : undefined}
                      onClick={() => onChoose(id)}
                      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(id)}
                      onPointerLeave={() => onHover(null)}
                      onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover(id)}
                      onBlur={() => onHover(null)}
                      className={cn(PILL, "aria-[current]:bg-primary aria-[current]:text-primary-foreground")}
                    >
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </>
        )}
      </div>
    </main>
  );
}
