"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import { boxOf, CARD_COMES, CARD_FROM, layoutOf, seen } from "../library3d/scenes/FrontDeskScene/frontDesk";
import { BookCard } from "./BookCard";
import { type DeskBook, onDesk } from "./state";
import { UploadScreen } from "./UploadScreen";
import { useUpload } from "./useUpload";

/** The computer's screen is laid out this wide, in pixels, and scaled to its place in the picture. */
const SCREEN = { wide: 520, upright: 370 };

type Props = {
  /** the reader stands at the desk; away from it nothing is shown, but a book half brought is kept */
  here: boolean;
  onBook: (book: DeskBook | null) => void;
  /** there is a new book in the library */
  onSaved: () => void;
  onShelf: () => void;
  onListen: () => void;
};

/** The controls of the front desk, laid exactly over the computer's screen and the card's stand in the picture. */
export default function FrontDesk({ here, onBook, onSaved, onShelf, onListen }: Props) {
  const { desk, send, write, save, clear } = useUpload(onSaved);
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const el = frame.current!;
    const watch = new ResizeObserver(() => setSize(el.clientWidth ? { width: el.clientWidth, height: el.clientHeight } : null));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useLayoutEffect(() => onBook(onDesk(desk)), [desk, onBook]);
  // Walking away from a saved book clears the desk for the next.
  const [washere, setWasHere] = useState(here);
  if (washere !== here) {
    setWasHere(here);
    if (!here && desk.at === "saved") clear();
  }

  const layout = size && layoutOf(size.width / size.height, desk.at === "form");
  const upright = !layout?.card;
  const screen = size && layout && boxOf(layout.screen, size.width, size.height);
  const wide = upright ? SCREEN.upright : SCREEN.wide;
  return (
    <div ref={frame} className="pointer-events-none fixed inset-x-0 top-0 h-lvh" hidden={!here}>
      {here && layout && screen && (
        <section aria-label="Front desk" className="animate-in duration-500 fade-in-0 motion-reduce:animate-none">
          {/* Upright, the card covers the lower part of the page, and the book stands before the screen. */}
          <div
            hidden={upright && desk.at === "form"}
            style={{ left: screen.left, top: screen.top, width: wide, height: (wide * screen.height) / screen.width, transform: `scale(${screen.width / wide})` }}
            className="pointer-events-auto absolute origin-top-left"
          >
            <UploadScreen desk={desk} upright={upright} onSend={send} onShelf={onShelf} onListen={onListen} onClear={clear} />
          </div>
          {desk.at === "form" && (
            <div
              // In step with the card in the picture, so it is never seen blank.
              style={layout.card ? { ...boxOf(layout.card, size.width, size.height), ["--from" as string]: `${(CARD_FROM / seen(layout.card.away, size.width / size.height)) * size.height}px`, animationDuration: `${CARD_COMES}s` } : undefined}
              className={cn(
                "pointer-events-auto motion-reduce:animate-none",
                layout.card ? "desk-card-in absolute" : "fixed animate-in duration-500 inset-x-0 bottom-0 mx-auto max-h-[72dvh] w-[min(25rem,96vw)] overflow-y-auto overscroll-contain rounded-t-[1.6rem] slide-in-from-bottom-full",
              )}
            >
              <BookCard form={desk.form} english={desk.english} saving={desk.saving} problem={desk.problem} onWrite={write} onSave={() => void save()} className={layout.card ? "h-full" : undefined} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
