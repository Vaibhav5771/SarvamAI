"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { motion, type PanInfo, useReducedMotion } from "motion/react";
import { type KeyboardEvent, useRef, type WheelEvent } from "react";

import { cn } from "@/lib/utils";

import { Cover } from "./Cover";
import type { Audiobook } from "./catalogue";
import { ROUND } from "./styles";

/* After Kokonut UI's Card Stack (kokonutui.com, MIT): a squared-up pile, whose top card is thrown to its bottom. */
const TILTS = [0, -3, 2.5, -1.5];
const DEEPEST = TILTS.length - 1;
const FAR = 90; // pixels
const FAST = 450; // pixels a second
const WHEEL_REST = 320; // milliseconds between two cards, however long the wheel spins

type Props = { books: Audiobook[]; selected: number; onSelect: (id: number) => void; onOpen: () => void };

/** The books as a pile of cards: throw the top one, scroll, or use the arrow keys. */
export function CardStack({ books, selected, onSelect, onOpen }: Props) {
  const calm = useReducedMotion();
  const n = books.length;
  const top = Math.max(0, books.findIndex((b) => b.id === selected));
  const last = useRef(0);
  const dragged = useRef(false);
  const step = (way: 1 | -1) => n > 1 && onSelect(books[(top + way + n) % n].id);

  const onWheel = (e: WheelEvent) => {
    const by = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(by) < 6 || e.timeStamp - last.current < WHEEL_REST) return;
    last.current = e.timeStamp;
    step(by > 0 ? 1 : -1);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const way = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as const)[e.key];
    if (!way) return;
    e.preventDefault();
    step(way);
  };
  const onDragEnd = (_: unknown, { offset, velocity }: PanInfo) => {
    if (Math.abs(offset.x) > FAR || Math.abs(velocity.x) > FAST) step(offset.x < 0 ? 1 : -1);
  };

  return (
    <div className="flex min-h-0 flex-col items-center gap-2" onWheel={onWheel} onKeyDown={onKeyDown}>
      <div className="relative min-h-0 w-full flex-1 [container-type:size]">
        {books.map((book, i) => {
          const depth = (i - top + n) % n;
          const d = Math.min(depth, DEEPEST);
          const first = depth === 0;
          if (depth > DEEPEST + 1 && depth !== n - 1) return null; // out of sight, and not about to come up
          return (
            <motion.button
              key={book.id}
              type="button"
              aria-label={`${book.title}, by ${book.author}. Listen`}
              aria-hidden={!first}
              tabIndex={first ? 0 : -1}
              onPointerDown={() => (dragged.current = false)}
              onDragStart={() => (dragged.current = true)}
              onClick={() => first && !dragged.current && onOpen()}
              drag={first && n > 1 ? "x" : false}
              dragSnapToOrigin
              dragElastic={0.7}
              dragConstraints={{ left: 0, right: 0 }}
              onDragEnd={onDragEnd}
              initial={false}
              animate={{ x: 0, y: d * 15, rotate: TILTS[d], scale: 1 - d * 0.05, opacity: depth > DEEPEST ? 0 : 1 }}
              transition={calm ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 26 }}
              style={{ zIndex: n - depth, background: `linear-gradient(165deg, color-mix(in oklab, ${book.cloth} 74%, #2a1d5c), color-mix(in oklab, ${book.cloth} 30%, #120d24))` }}
              className={cn(
                "absolute inset-x-0 top-1 mx-auto flex h-[calc(100cqh-3.75rem)] max-h-[32rem] origin-bottom max-w-[86cqw] flex-col items-center gap-[4cqh] overflow-hidden rounded-[1.75rem] border border-white/18 p-[4.5cqh] text-left outline-none aspect-5/7",
                "shadow-[0_22px_44px_-18px_rgb(0_0_0/0.9)] focus-visible:ring-2 focus-visible:ring-ring",
                first ? "cursor-grab touch-pan-y active:cursor-grabbing" : "pointer-events-none",
              )}
            >
              <Cover book={book} className="min-h-0 flex-1" />
              <span className="w-full shrink-0">
                <span className="block truncate text-[max(1rem,4.4cqh)] leading-tight font-semibold tracking-tight text-white">{book.title}</span>
                <span className="mt-0.5 flex items-center justify-between gap-2 text-[max(0.75rem,3cqh)] text-white/75">
                  <span className="truncate">{book.author}</span>
                  <span className="shrink-0 rounded-full bg-white/14 px-2 py-0.5 text-[0.85em]">{book.genre}</span>
                </span>
              </span>
            </motion.button>
          );
        })}
      </div>
      {n > 1 && (
        <div className="flex shrink-0 items-center gap-3">
          <button type="button" aria-label="Previous audiobook" onClick={() => step(-1)} className={ROUND}>
            <ChevronLeft aria-hidden className="size-4.5" />
          </button>
          <span className="min-w-12 text-center text-xs text-muted-foreground tabular-nums">
            {top + 1} of {n}
          </span>
          <button type="button" aria-label="Next audiobook" onClick={() => step(1)} className={ROUND}>
            <ChevronRight aria-hidden className="size-4.5" />
          </button>
        </div>
      )}
    </div>
  );
}
