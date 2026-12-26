"use client";

import { Headphones, Play } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

import { CardStack } from "./CardStack";
import { Cover } from "./Cover";
import { useAbout } from "./hooks";
import { type Audiobook, genresOf } from "./catalogue";
import { CHIP, MAIN } from "./styles";

type Props = { books: Audiobook[]; selected: number; onSelect: (id: number) => void; onPlay: () => void };

/** All that can be listened to: filters, the pile of cards, a few words about the top one, and a strip of everything. */
export function Library({ books, selected, onSelect, onPlay }: Props) {
  const [genre, setGenre] = useState<string | null>(null);
  const shown = genre ? books.filter((b) => b.genre === genre) : books;
  const book = shown.find((b) => b.id === selected) ?? shown[0];
  const about = useAbout(book);
  const choose = (next: string | null) => {
    setGenre(next);
    const list = next ? books.filter((b) => b.genre === next) : books;
    if (!list.some((b) => b.id === selected)) onSelect(list[0].id);
  };

  return (
    <div className="flex min-h-0 flex-1 animate-in flex-col duration-500 fade-in-0 motion-reduce:animate-none">
      <div role="group" aria-label="Genre" className="flex shrink-0 gap-1.5 overflow-x-auto px-5 pb-2 [scrollbar-width:none]">
        {[null, ...genresOf(books)].map((g) => (
          <button key={g ?? "all"} type="button" aria-pressed={genre === g} onClick={() => choose(g)} className={CHIP}>
            {g ?? "All"}
          </button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-3 px-5 pb-4 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] @3xl:grid-rows-1 @3xl:gap-8 @3xl:pb-0">
        <CardStack books={shown} selected={book.id} onSelect={onSelect} onOpen={onPlay} />
        <div className="flex min-h-0 flex-col justify-center gap-2 @3xl:gap-3 @3xl:pr-6">
          <div key={book.id} className="flex min-h-0 animate-in flex-col gap-1.5 duration-300 fade-in-0 slide-in-from-right-3 motion-reduce:animate-none @3xl:gap-2.5">
            <h2 className="text-xl leading-[1.05] font-semibold tracking-[-0.03em] text-balance @3xl:text-[2.75rem]">{book.title}</h2>
            <p className="text-sm text-muted-foreground">
              {[book.author, book.genre, `${book.pages} pages`].filter(Boolean).join(" · ")}
            </p>
            {about === undefined ? (
              <div role="status" aria-label="Writing a few words about this book" className="grid max-w-prose gap-2 py-1.5 @max-3xl:hidden">
                {["w-full", "w-[94%]", "w-[88%]", "w-1/2"].map((w) => (
                  <span key={w} className={cn("h-3 animate-pulse rounded-full bg-foreground/10 motion-reduce:animate-none", w)} />
                ))}
              </div>
            ) : (
              about && <p className="line-clamp-2 max-w-prose overflow-hidden text-[0.8125rem] leading-relaxed text-foreground/85 @3xl:line-clamp-6 @3xl:text-[0.9375rem]">{about}</p>
            )}
          </div>
          <button type="button" onClick={onPlay} className={cn(MAIN, "self-start @max-3xl:w-full")}>
            <Play aria-hidden className="size-4 fill-current" />
            {book.page ? `Continue from page ${book.page}` : "Play"}
          </button>
        </div>
      </div>

      <ul aria-label="All audiobooks" className="flex shrink-0 gap-2 overflow-x-auto px-5 pt-3 pb-4 [scrollbar-width:none] @max-3xl:hidden">
        {shown.map((b) => (
          <li key={b.id} className="shrink-0">
            <button
              type="button"
              aria-current={b.id === book.id || undefined}
              onClick={() => onSelect(b.id)}
              className="flex h-15 w-52 cursor-pointer items-center gap-3 rounded-2xl border border-white/8 bg-white/5 p-2 text-left transition-colors duration-[var(--duration-fast)] outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-ring aria-[current]:border-white/40 aria-[current]:bg-white/14"
            >
              <Cover book={b} className="h-full shadow-none" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.8125rem]">{b.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{b.author}</span>
              </span>
              {b.id === book.id && <Headphones aria-hidden className="mr-1 size-4 shrink-0" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
