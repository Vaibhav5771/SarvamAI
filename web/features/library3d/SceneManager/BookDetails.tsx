"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

import type { Genre } from "../CameraController/hall";
import type { Book } from "../scenes/InteriorScene/books";
import { wordsOf } from "../scenes/OpenBookScene/bookPages";
import type { Printed } from "../scenes/OpenBookScene/bookPages";
import { BookActions } from "./BookActions";
import { useBookContent } from "./useBookContent";

type Props = {
  genre: Genre;
  book: Book;
  /** leaves turned to the left; 0 until the book lies open */
  turned: number;
  /** on a narrow screen, the page looked at: -1 left, 1 right; 0 is both */
  focus: number;
  onPages: (pages: Printed[]) => void;
  onStep: (way: 1 | -1) => void;
  onPutBack: () => void;
};

/** The words of the open book. Readers see them printed on its pages, in the picture; here they are fetched, handed to
    the picture, and said again for a screen reader. The only things to see are the actions at the edge. */
export function BookDetails({ genre, book, turned, focus, onPages, onStep, onPutBack }: Props) {
  const { pages, marks, mark, failed, href } = useBookContent(genre, book, turned);
  useLayoutEffect(() => onPages(pages), [pages, onPages]);

  // The arrows turn pages while a book is open. Taken on the way down, before the hall's own camera hears them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const way = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
      if (!way || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      onStep(way as 1 | -1);
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [onStep]);

  const self = useRef<HTMLElement>(null);
  useEffect(() => self.current?.focus({ preventScroll: true }), []);

  const [left, right] = [turned > 0 ? pages[2 * turned - 1] : undefined, pages[2 * turned]];
  const seen = turned === 0 ? [] : focus < 0 ? [left] : focus > 0 ? [right] : [left, right];
  return (
    <section ref={self} tabIndex={-1} aria-label={`${book.title}, open`} className="outline-none">
      <div aria-live="polite" className="sr-only">
        {seen.map((p, i) => p && <p key={i}>{wordsOf(p)}</p>)}
      </div>
      <BookActions
        href={href}
        always={!!href}
        marks={marks}
        failed={failed}
        back={turned > 0}
        on={pages.length > 2 * turned + 1 || focus < 0}
        onStep={onStep}
        onMark={mark}
        onClose={onPutBack}
      />
    </section>
  );
}
