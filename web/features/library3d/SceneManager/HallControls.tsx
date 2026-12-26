"use client";

import { ArrowLeft } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef } from "react";

import { AccountMenu } from "@/components/editorial/AccountMenu";
import { Wordmark } from "@/components/editorial/Editorial";
import { cn } from "@/lib/utils";

import hall from "../data/interior.json" with { type: "json" };
import type { OpenBook } from "./BookControls";

/* The lists of books are of no use at the login page, so they come when a door opens. */
const BookControls = dynamic(() => import("./BookControls"), { ssr: false });

export const PILL =
  "pointer-events-auto inline-flex h-11 shrink-0 cursor-pointer items-center rounded-full bg-background/65 px-4 text-sm whitespace-nowrap outline-none backdrop-blur-sm " +
  "transition-colors duration-[var(--duration-fast)] hover:bg-background/85 focus-visible:ring-2 focus-visible:ring-ring";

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
  onHover: (id: string | null) => void;
  onChoose: (id: string | null) => void;
  onOpen: (door: number) => void;
  onPoint: (book: number | null) => void;
  onPick: (book: number) => void;
  onPutBack: () => void;
  open: OpenBook;
};

/** What lies over the hall. Every cabinet in the picture is also a button in the bar, so the
    hall can be used without a pointer or without seeing it. */
export function HallControls({ state, at, door, arrived, hint, reading, book, onHover, onChoose, onOpen, onPoint, onPick, onPutBack, open }: Props) {
  const genre = hall.genres.find((g) => g.id === at);
  const label = genre?.label;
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
      if (book !== null) onPutBack(); // first the book, then the way back
      else goBack();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [at, book, goBack, onPutBack]);

  return (
    <main className="dark pointer-events-none fixed inset-0 z-20 flex animate-in flex-col justify-between overflow-hidden text-foreground duration-700 select-none fade-in-0 motion-reduce:animate-none">
      <h1 className="sr-only">The reading hall</h1>
      <header className="flex items-center justify-between gap-4 bg-linear-to-b from-background/60 to-transparent px-5 pt-4 pb-10 xs:px-7">
        <Wordmark />
        <div className="flex items-center gap-3 [&>*]:pointer-events-auto">
          <Link href="/shelf" className={PILL}>
            Your shelf
          </Link>
          <AccountMenu />
        </div>
      </header>

      {state === "loading" && <p className="animate-in text-center font-serif text-lg text-muted-foreground delay-700 duration-500 fill-mode-both fade-in-0">Opening the reading hall…</p>}
      {state === "failed" && (
        <div role="alert" className="grid justify-items-center gap-4 px-6 text-center">
          <p className="font-serif text-2xl">The reading hall couldn’t open on this device.</p>
          <Link href="/shelf" className={PILL}>
            Go to your shelf
          </Link>
        </div>
      )}

      <div className="flex flex-col items-center gap-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {state === "ready" && (
          <>
            <p role="status" className="sr-only">
              {label ? (arrived ? `You are at the ${label} cabinet. ${door === null ? "Its doors are shut." : `Door ${door + 1} of ${genre?.bays} is open.`}` : `Walking to ${label}.`) : arrived ? "You are in the library." : "Walking back to the library."}
            </p>
            {hint && <p className="rounded-full bg-background/50 px-4 py-1.5 text-sm backdrop-blur-sm">Drag to look around, or choose a cabinet</p>}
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
            {label && (
              <button type="button" onClick={goBack} className={cn(PILL, "animate-in gap-2 md:absolute md:top-20 md:left-7 duration-300 fade-in-0 motion-reduce:animate-none")}>
                <ArrowLeft aria-hidden className="size-4" />
                Back to Library
              </button>
            )}
            <nav aria-label="Genres" className="pointer-events-auto max-w-full overflow-x-auto px-4 [scrollbar-width:none]">
              <ul ref={genres} className="flex w-max gap-2 p-1">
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
