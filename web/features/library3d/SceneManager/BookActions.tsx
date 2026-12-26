"use client";

import { ArrowLeft, BookOpen, BookmarkCheck, BookmarkPlus, ChevronLeft, ChevronRight, Heart } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const QUIET =
  "pointer-events-auto inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2.5 rounded-full px-3 text-sm whitespace-nowrap text-foreground/85 outline-none transition-colors duration-[var(--duration-fast)] " +
  "hover:bg-background/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent aria-pressed:text-foreground md:justify-start";

export type Marks = { on_shelf: boolean; favourite: boolean };

type Props = {
  /** where its text can be read; null when the library has only the book, not its text */
  href: string | null;
  /** null until they are known */
  marks: Marks | null;
  /** its text is in Smriti, so it is on every shelf already */
  always: boolean;
  failed: string | null;
  back: boolean;
  on: boolean;
  onStep: (way: 1 | -1) => void;
  onMark: (marks: Marks) => void;
  onClose: () => void;
};

/** What a reader can do with the book in their hands, kept to the edge of the picture. */
export function BookActions({ href, marks, always, failed, back, on, onStep, onMark, onClose }: Props) {
  const label = (text: ReactNode) => <span className="max-md:sr-only">{text}</span>;
  return (
    <div className="flex animate-in flex-col items-center gap-1 delay-[2200ms] duration-700 fill-mode-both fade-in-0 motion-reduce:animate-none motion-reduce:delay-0 md:absolute md:top-1/2 md:right-[max(1rem,2.5vw)] md:-translate-y-1/2 md:items-start">
      <div role="group" aria-label="This book" className="flex items-center gap-1 rounded-full bg-background/50 px-1 backdrop-blur-sm md:flex-col md:items-stretch md:rounded-3xl md:p-1.5">
        <div className="flex">
          <button type="button" disabled={!back} onClick={() => onStep(-1)} aria-label="Turn a page back" title="Turn a page back" className={QUIET}>
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <button type="button" disabled={!on} onClick={() => onStep(1)} aria-label="Turn the page" title="Turn the page" className={QUIET}>
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </div>
        {href && (
          <Link href={href} title="Read Book" className={QUIET}>
            <BookOpen aria-hidden className="size-4" />
            {label("Read Book")}
          </Link>
        )}
        <button
          type="button"
          disabled={always || !marks}
          aria-pressed={always || !!marks?.on_shelf}
          title={always || marks?.on_shelf ? "On my shelf" : "Add to My Shelf"}
          onClick={() => marks && onMark({ ...marks, on_shelf: !marks.on_shelf })}
          className={cn(QUIET, always && "disabled:opacity-70")}
        >
          {always || marks?.on_shelf ? <BookmarkCheck aria-hidden className="size-4" /> : <BookmarkPlus aria-hidden className="size-4" />}
          {label(always || marks?.on_shelf ? "On my shelf" : "Add to My Shelf")}
        </button>
        <button type="button" disabled={!marks} aria-pressed={!!marks?.favourite} title={marks?.favourite ? "A favourite" : "Mark as Favourite"} onClick={() => marks && onMark({ ...marks, favourite: !marks.favourite })} className={QUIET}>
          <Heart aria-hidden className={cn("size-4", marks?.favourite && "fill-current")} />
          {label(marks?.favourite ? "A favourite" : "Mark as Favourite")}
        </button>
        <button type="button" onClick={onClose} title="Back to Bookshelf" className={QUIET}>
          <ArrowLeft aria-hidden className="size-4" />
          {label("Back to Bookshelf")}
        </button>
      </div>
      {failed && (
        <p role="alert" className="max-w-52 rounded-xl bg-background/70 px-3 py-2 text-xs backdrop-blur-sm">
          {failed}
        </p>
      )}
    </div>
  );
}
