"use client";

import { ArrowLeft, BookUp, Headphones, Orbit, SkipForward } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";

import { AccountMenu } from "@/components/editorial/AccountMenu";
import { Wordmark } from "@/components/editorial/Editorial";
import { PILL } from "@/components/editorial/pill";
import StackedEmptyState from "@/components/kokonutui/stacked-empty-state";
import type { DeskBook } from "@/features/uploads/state";
import { cn } from "@/lib/utils";

import type { Listening } from "../CameraController/InteriorCamera";
import { cabinetOf, FRONT_DESK, MINE, SOLAR } from "../data/cabinets";
import { deskOf, DESKS } from "../scenes/AudiobookScene/screen";
import type { Upload } from "../scenes/InteriorScene/books";
import type { Solar } from "../scenes/SolarScene/solar";
import type { OpenBook } from "./BookControls";
import { GenreMenu } from "./GenreMenu";
import { HallOpening } from "./HallOpening";
import type { ToHear } from "./LibraryBackdrop";

/* The lists of books are of no use at the login page, so they come when a door opens. */
const BookControls = dynamic(() => import("./BookControls"), { ssr: false });
const FrontDesk = dynamic(() => import("@/features/uploads/FrontDesk"), { ssr: false });
const SolarPanel = dynamic(() => import("./SolarPanel"), { ssr: false });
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
  /** the reader's own books; and at the front desk: the one they are bringing, one that is saved, and where to from there */
  own: Upload[];
  onBook: (book: DeskBook | null) => void;
  onSaved: () => void;
  onRemoved: () => void;
  onShelf: () => void;
  onTablets: () => void;
  /** what the solar system shows, and how it is changed */
  solar: Solar;
  /** at the listening desk: what they do there, putting the headphones on, and taking them off */
  listening: Listening;
  /** the book they are taking there from its cabinet; and a way past the walk and the sitting down */
  toHear: ToHear | null;
  onSkip: () => void;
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

/** Before My Shelf while nothing stands on it. Kokonut UI's Stacked Empty State, on glass. */
function EmptyShelf({ onBring }: { onBring: () => void }) {
  return (
    <StackedEmptyState
      icon={BookUp}
      title="Your shelf is empty"
      description="Bring a PDF to the front desk, and it will stand here as a book of your own."
      actions={
        <button type="button" onClick={onBring} className={cn(PILL, "gap-2 bg-primary px-5 text-primary-foreground hover:bg-primary/90")}>
          <BookUp aria-hidden className="size-4" />
          Bring a book
        </button>
      }
      className="empty-shelf pointer-events-auto mb-4 w-[min(22rem,92vw)] animate-in rounded-3xl bg-background/75 px-6 pt-7 pb-6 shadow-lg backdrop-blur-xl duration-500 fade-in-0 slide-in-from-bottom-3 motion-reduce:animate-none md:absolute md:top-1/2 md:left-1/2 md:mb-0 md:-translate-1/2"
    />
  );
}

/** What lies over the hall. Every cabinet in the picture is also in the bar, the genres in one menu, so the
    hall can be used without a pointer or without seeing it. */
export function HallControls({ state, at, door, arrived, hint, reading, book, own, onBook, onSaved, onRemoved, onShelf, onTablets, solar, listening, toHear, onSkip, onListen, onLeave, onHover, onChoose, onOpen, onPoint, onPick, onPutBack, atBook, open }: Props) {
  const genre = cabinetOf(at);
  const desk = deskOf(at);
  const atDesk = desk !== null;
  const atFront = at === FRONT_DESK;
  const atSolar = at === SOLAR;
  const barHidden = atBook || atFront || atSolar || !!toHear;
  const label = atDesk ? "Audiobooks" : atSolar ? "Solar System" : atFront ? "Front Desk" : genre?.label;
  // The desk's controls come with the first visit, and stay: a book half brought is still there on the next.
  const [visited, setVisited] = useState(false);
  if (atFront && !visited) setVisited(true);
  const places = useRef<HTMLUListElement>(null);

  // The button that leads back goes away with its use, so the keyboard returns to the place left behind.
  const goBack = useCallback(() => {
    const left = places.current?.querySelector<HTMLElement>("[aria-current]");
    left?.focus({ preventScroll: true });
    onChoose(null);
    // On the way to a tablet the bar is hidden, and takes focus only once it shows again.
    if (toHear) requestAnimationFrame(() => left?.focus({ preventScroll: true }));
  }, [onChoose, toHear]);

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
        {/* The tablet fills the picture, so there the way out takes this corner instead of standing below it. */}
        {listening ? (
          <button type="button" onClick={onLeave} disabled={listening === "out"} className={cn(PILL, "gap-2")}>
            <ArrowLeft aria-hidden className="size-4" />
            Back to Library
          </button>
        ) : (
          <Wordmark />
        )}
        <div className="flex items-center gap-3 [&>*]:pointer-events-auto">
          <AccountMenu />
        </div>
      </header>

      {state !== "failed" && <HallOpening loading={state === "loading"} />}
      {state === "failed" && (
        <div role="alert" className="grid justify-items-center gap-4 px-6 text-center">
          <p className="font-serif text-2xl">The reading hall couldn’t open on this device.</p>
          <button type="button" onClick={() => location.reload()} className={PILL}>
            Try again
          </button>
        </div>
      )}

      {(listening === "on" || listening === "out") && <AudiobookTablet hue={DESKS[desk ?? 0].hue} leaving={listening === "out"} hear={toHear} />}

      {atSolar && arrived && state === "ready" && <SolarPanel solar={solar} />}

      {visited && state === "ready" && <FrontDesk here={atFront && arrived} onBook={onBook} onSaved={onSaved} onShelf={onShelf} onListen={onTablets} />}

      {state === "ready" && (listening === "in" || (toHear && !listening)) && (
        <button type="button" autoFocus onClick={onSkip} className={cn(PILL, "absolute right-5 bottom-24 z-10 animate-in gap-2 px-5 duration-300 fade-in-0 md:right-7 md:bottom-7 motion-reduce:animate-none")}>
          Skip to the audiobook
          <SkipForward aria-hidden className="size-4" />
        </button>
      )}

      <div hidden={!!listening} className="flex flex-col items-center gap-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {state === "ready" && (
          <>
            <p role="status" className="sr-only">
              {atSolar ? (arrived ? "You are at the solar system." : "Walking to the solar system.") : atDesk ? (arrived ? `You are at the ${DESKS[desk].name} listening desk.` : `Walking to the ${DESKS[desk].name} listening desk.`) : atFront ? (arrived ? "You are at the front desk." : "Walking to the front desk.") : label ? (arrived ? `You are at the ${label} cabinet. ${door === null ? "Its doors are shut." : `Door ${door + 1} of ${genre?.bays} is open.`}` : `Walking to ${label}.`) : arrived ? "You are in the library." : "Walking back to the library."}
            </p>
            {hint && <p className="rounded-full bg-background/50 px-4 py-1.5 text-sm backdrop-blur-sm">Drag to look around, or choose a cabinet</p>}
            {/* The desks in the picture need a pointer; these are the same four for the keyboard, seen only when reached with it. */}
            {atDesk && (
              <div role="group" aria-label="Listening desks" className="flex gap-2 not-focus-within:sr-only">
                {DESKS.map(({ id, name }) => (
                  <button key={id} type="button" aria-pressed={id === at} onClick={() => id !== at && onChoose(id)} className={cn(PILL, "aria-pressed:bg-primary aria-pressed:text-primary-foreground")}>
                    {name} desk
                  </button>
                ))}
              </div>
            )}
            {atDesk && arrived && (
              <button type="button" onClick={onListen} className={cn(PILL, "animate-in gap-2.5 bg-primary px-5 text-primary-foreground duration-300 fade-in-0 hover:bg-primary/90 motion-reduce:animate-none")}>
                <Headphones aria-hidden className="size-4" />
                Put on the headphones
              </button>
            )}
            {genre === MINE && arrived && !own.length && <EmptyShelf onBring={() => onChoose(FRONT_DESK)} />}
            {genre && arrived && door === null && (genre !== MINE || own.length > 0) && <p className="rounded-full bg-background/50 px-4 py-1.5 text-sm backdrop-blur-sm">Click a door to see its books</p>}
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
            {genre && door !== null && reading && <BookControls key={`${genre.id}-${door}`} genre={genre} own={genre === MINE ? own : undefined} onRemoved={onRemoved} door={door} book={book} onPoint={onPoint} onPick={onPick} onPutBack={onPutBack} {...open} />}
            {label && !atBook && (
              <button type="button" onClick={goBack} className={cn(PILL, (atFront || atSolar) && "max-md:absolute max-md:top-20 max-md:left-5", "animate-in gap-2 md:absolute md:top-20 md:left-7 duration-300 fade-in-0 motion-reduce:animate-none")}>
                <ArrowLeft aria-hidden className="size-4" />
                Back to Library
              </button>
            )}
            <nav aria-label="Places in the library" hidden={barHidden} className="pointer-events-auto max-w-full overflow-x-auto px-4 [scrollbar-width:none]">
              <ul ref={places} className="flex w-max gap-2 p-1">
                <li>
                  <button
                    type="button"
                    aria-current={atSolar ? "location" : undefined}
                    onClick={() => onChoose(SOLAR)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && onHover(SOLAR)}
                    onPointerLeave={() => onHover(null)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover(SOLAR)}
                    onBlur={() => onHover(null)}
                    className={cn(PILL, "gap-2")}
                  >
                    <Orbit aria-hidden className="size-4" />
                    Solar System
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    aria-current={atDesk ? "location" : undefined}
                    onClick={() => onChoose(at !== null && atDesk ? at : DESKS[0].id)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && onHover(DESKS[desk ?? 0].id)}
                    onPointerLeave={() => onHover(null)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover(DESKS[desk ?? 0].id)}
                    onBlur={() => onHover(null)}
                    className={cn(PILL, "gap-2 aria-[current]:bg-primary aria-[current]:text-primary-foreground")}
                  >
                    <Headphones aria-hidden className="size-4" />
                    Audiobooks
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onChoose(FRONT_DESK)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && onHover(FRONT_DESK)}
                    onPointerLeave={() => onHover(null)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover(FRONT_DESK)}
                    onBlur={() => onHover(null)}
                    className={cn(PILL, "gap-2")}
                  >
                    <BookUp aria-hidden className="size-4" />
                    Front Desk
                  </button>
                </li>
                {/* Gone while the bar is hidden, so an open menu never stays behind when Smriti leads the reader away. */}
                <li>{!barHidden && <GenreMenu at={at} onChoose={onChoose} onHover={onHover} />}</li>
                <li>
                  <button
                    type="button"
                    aria-current={genre === MINE ? "location" : undefined}
                    onClick={() => onChoose(MINE.id)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && onHover(MINE.id)}
                    onPointerLeave={() => onHover(null)}
                    onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover(MINE.id)}
                    onBlur={() => onHover(null)}
                    className={cn(PILL, "aria-[current]:bg-primary aria-[current]:text-primary-foreground")}
                  >
                    {MINE.label}
                  </button>
                </li>
              </ul>
            </nav>
          </>
        )}
      </div>
    </main>
  );
}
