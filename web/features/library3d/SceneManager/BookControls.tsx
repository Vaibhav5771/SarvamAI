"use client";

import { useEffect, useMemo, useRef } from "react";

import { PILL } from "@/components/editorial/pill";

import type { Genre } from "../CameraController/hall";
import { booksOf, type Upload } from "../scenes/InteriorScene/books";
import { doorAt } from "../scenes/InteriorScene/doors";
import { shelved } from "../scenes/InteriorScene/ownBooks";
import type { Printed } from "../scenes/OpenBookScene/bookPages";
import { BookDetails } from "./BookDetails";
import type { ToHear } from "./LibraryBackdrop";

type Props = {
  genre: Genre;
  /** the reader's own books, before their cabinet */
  own?: Upload[];
  /** one of them was taken out of the library for good */
  onRemoved: () => void;
  door: number;
  /** the book in the reader's hands */
  book: number | null;
  onPoint: (book: number | null) => void;
  onPick: (book: number) => void;
  onPutBack: () => void;
} & OpenBook;

/** The book in hand as the controls see it: how far it is turned, and how to turn it. */
export type OpenBook = {
  turned: number;
  focus: number;
  onPages: (pages: Printed[]) => void;
  onStep: (way: 1 | -1) => void;
  /** open it at a printed page */
  onGo: (page: number) => void;
  /** the reader has settled down to read, or stopped */
  onReading: (reading: boolean) => void;
  /** they would rather listen to it: to the tablets with it */
  onHear: (book: ToHear) => void;
};

/** The books behind the open door for the keyboard and the screen reader, and the one taken out. */
export default function BookControls({ genre, own, onRemoved, door, book, onPoint, onPick, onPutBack, ...open }: Props) {
  const list = useMemo(() => (own ? shelved(own) : booksOf(genre)), [own, genre]);
  const behind = useMemo(() => list.filter((b) => doorAt(genre, b.x) === door).sort((a, b) => a.shelf - b.shelf || a.x - b.x), [list, genre, door]);
  const taken = book === null ? null : list[book];

  // The keyboard goes with the book, and back to its name in the list.
  const from = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (book !== null) return;
    from.current?.focus({ preventScroll: true });
    from.current = null;
  }, [book]);

  if (!list.length) return null; // an empty shelf speaks for itself: HallControls
  return (
    <>
      <p role="status" className="sr-only">
        {taken ? `You took out ${taken.title} by ${taken.author}.` : `${behind.length} books can be taken out.`}
      </p>
      {!taken && (
        <p className="rounded-full bg-background/50 px-4 py-1.5 text-sm backdrop-blur-sm">
          <span className="pointer-coarse:hidden">Click</span>
          <span className="not-pointer-coarse:hidden">Tap</span> a titled book to take it out
        </p>
      )}
      <div role="group" aria-label={`Books behind door ${door + 1}`} inert={taken !== null} className="max-w-full overflow-x-auto px-4 [scrollbar-width:none] not-focus-within:sr-only">
        <div className="flex w-max gap-2 p-1">
          {behind.map((b) => (
            <button
              key={b.id}
              type="button"
              onFocus={(e) => e.currentTarget.matches(":focus-visible") && onPoint(b.id)}
              onBlur={() => onPoint(null)}
              onClick={(e) => {
                from.current = e.currentTarget;
                onPick(b.id);
              }}
              className={PILL}
            >
              {b.title}, {b.author}
            </button>
          ))}
        </div>
      </div>
      {taken && <BookDetails key={taken.id} genre={genre} book={taken} onPutBack={onPutBack} onRemoved={onRemoved} {...open} />}
    </>
  );
}
