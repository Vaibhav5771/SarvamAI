"use client";

import { Headphones, Play } from "lucide-react";

import { LANGUAGES, MAIN, NARRATED } from "@/lib/languages";
import { cn } from "@/lib/utils";

import { READABLE } from "../library3d/data/bookMeta";
import { audiobooks } from "./catalogue";
import { Cover } from "./Cover";

export const SHOWN = audiobooks(READABLE.map((title, i) => ({ book_id: i + 1, title, n_pages: 1 }))).slice(0, 5);
const BARS = [0.35, 0.8, 0.5, 1, 0.65, 0.3, 0.9, 0.55, 0.75, 0.4, 1, 0.6, 0.85, 0.45, 0.7, 0.3];

/** The tablet's screen until somebody sits down to it. It is real HTML, set into the picture behind the glass
    (AudiobookScene), so it is as sharp as the page itself at any distance. Sizes are in its own pixels. */
export function Welcome({ width, height, hue }: { width: number; height: number; hue: number }) {
  const upright = height > width;
  const half = (SHOWN.length - 1) / 2;
  const front = SHOWN[Math.ceil(half)];
  return (
    <div style={{ width, height }} className="dark relative overflow-hidden bg-(--tablet) font-sans text-white select-none">
      <span className="tablet-aurora absolute inset-0" data-upright={upright} style={{ filter: `hue-rotate(${hue}deg)` }} />
      <div className={cn("relative flex size-full", upright ? "flex-col-reverse items-center justify-center gap-14 text-center" : "items-center justify-between pr-20 pl-22")}>
        <div className={cn("flex flex-col", upright ? "items-center" : "items-start")}>
          <p className="flex items-center gap-3.5 text-[1.9rem] font-medium text-white/80">
            <Headphones className="size-8" />
            Smriti Audiobooks
          </p>
          <p className="mt-5 text-[6.4rem] leading-[0.98] font-semibold tracking-[-0.045em]">
            Hear your
            <br />
            library.
          </p>
          <p className="mt-6 text-[1.9rem] text-white/75">Read aloud by Sarvam AI</p>
          <p className="mt-9 flex gap-3.5">
            {NARRATED.slice(0, MAIN.length).map(({ code, label }) => (
              <span key={code} className={cn("flex h-15 items-center rounded-full border border-white/20 bg-white/12 px-6.5 text-[1.6rem] font-medium", code !== "en-IN" && "font-indic")}>
                {label}
              </span>
            ))}
            <span className="flex h-15 items-center px-2 text-[1.6rem] font-medium whitespace-nowrap text-white/75">+{LANGUAGES.length - MAIN.length} more</span>
          </p>
        </div>
        <div className="relative h-[34rem] w-[41rem] shrink-0">
          {SHOWN.map((book, i) => (
            <span key={book.id} className="absolute top-0 left-1/2 h-[29rem] origin-[50%_180%]" style={{ transform: `translateX(-50%) rotate(${(i - half) * 9.5}deg)`, zIndex: 10 - Math.round(Math.abs(i - Math.ceil(half)) * 2) }}>
              <Cover book={book} className="h-full shadow-[0_30px_60px_-14px_rgb(8_4_24/0.8)]" />
            </span>
          ))}
          <div className="tablet-glass absolute bottom-0 left-1/2 z-20 flex w-[33rem] -translate-x-1/2 items-center gap-5 rounded-[2.4rem] p-5 text-left">
            <span className="grid size-19 shrink-0 place-items-center rounded-full bg-white text-(--tablet)">
              <Play className="size-8 translate-x-0.5 fill-current" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[1.75rem] leading-tight font-semibold tracking-tight">{front.title}</span>
              <span className="block truncate text-[1.3rem] text-white/75">{front.author}</span>
            </span>
            <span className="tablet-voice flex h-16 shrink-0 items-center gap-[5px] pr-2">
              {BARS.map((tall, i) => (
                <span key={i} className="w-[5px] rounded-full" style={{ height: `${tall * 100}%`, animationDelay: `${-i * 0.19}s`, background: `color-mix(in oklab, var(--sphere-cyan) ${100 - (i / (BARS.length - 1)) * 100}%, var(--sphere-magenta))` }} />
              ))}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
