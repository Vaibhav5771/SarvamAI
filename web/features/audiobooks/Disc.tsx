"use client";

import { type PointerEvent, useRef } from "react";

import { Cover } from "./Cover";
import type { Audiobook } from "./catalogue";

/* The disc, its tonearm and the level bars of Kokonut UI's Now Playing (kokonutui.com, MIT), with the book's own
   cover for a label. */
const GROOVES = [27, 30, 33, 36, 39, 42, 45];
const TURN = 12; // seconds of the book that one turn by hand is worth

type Props = {
  book: Audiobook;
  playing: boolean;
  /** by hand: seconds from where it was, and then let go */
  onSpin: ((by: number) => void) | null;
  onLetGo: () => void;
};

export function Disc({ book, playing, onSpin, onLetGo }: Props) {
  const self = useRef<HTMLDivElement>(null);
  const hand = useRef<{ id: number; last: number; turned: number } | null>(null);
  const angle = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2);
  };
  const down = (e: PointerEvent) => {
    if (!onSpin || e.button !== 0 || hand.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    hand.current = { id: e.pointerId, last: angle(e), turned: 0 };
  };
  const move = (e: PointerEvent) => {
    const h = hand.current;
    if (h?.id !== e.pointerId) return;
    const now = angle(e);
    const by = now - h.last;
    h.turned += by > Math.PI ? by - 2 * Math.PI : by < -Math.PI ? by + 2 * Math.PI : by;
    h.last = now;
    self.current?.style.setProperty("rotate", `${h.turned}rad`);
    onSpin?.((h.turned / (2 * Math.PI)) * TURN);
  };
  const up = (e: PointerEvent) => {
    if (hand.current?.id !== e.pointerId) return;
    hand.current = null;
    self.current?.style.removeProperty("rotate");
    onLetGo();
  };
  return (
    <div className="relative aspect-square h-[min(36cqh,33cqw,16rem)] shrink-0">
      <div
        ref={self}
        title={onSpin ? "Spin to scrub" : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className={`size-full touch-none rounded-full shadow-[0_14px_30px_-10px_rgb(0_0_0/0.8)] select-none ${onSpin ? "cursor-grab active:cursor-grabbing" : ""}`}
      >
        <div data-playing={playing} className="disc-turn relative size-full">
          <svg aria-hidden viewBox="0 0 100 100" className="size-full">
            <circle cx="50" cy="50" r="50" className="fill-[oklch(0.1_0.003_70)]" />
            {GROOVES.map((r) => (
              <circle key={r} cx="50" cy="50" r={r} strokeWidth="0.5" className="fill-none stroke-white/9" />
            ))}
            <circle cx="50" cy="50" r="49.4" strokeWidth="0.6" className="fill-none stroke-white/18" />
          </svg>
          <span className="absolute inset-[26%] overflow-hidden rounded-full" style={{ background: book.cloth }}>
            <Cover book={book} className="absolute top-1/2 left-1/2 h-auto w-[118%] -translate-x-1/2 -translate-y-[40%] rounded-none shadow-none" />
          </span>
          <span className="absolute inset-[48%] rounded-full bg-background" />
        </div>
        {/* the light on the grooves stays where it is while the disc turns */}
        <span aria-hidden className="disc-shine pointer-events-none absolute inset-0 rounded-full" />
      </div>
      <svg aria-hidden viewBox="0 0 40 110" className="pointer-events-none absolute -top-[4%] -right-[13%] h-[82%] w-auto origin-[77.5%_10%] transition-transform duration-500 ease-[cubic-bezier(0.77,0,0.175,1)] motion-reduce:transition-none" style={{ transform: playing ? "rotate(11deg)" : "rotate(-8deg)" }}>
        <circle cx="31" cy="11" r="8" className="fill-[oklch(0.34_0.008_70)] stroke-[oklch(0.45_0.008_70)]" />
        <circle cx="31" cy="11" r="3" className="fill-[oklch(0.72_0.008_75)]" />
        <path d="M31 11 L31 70 L18 92" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" className="fill-none stroke-[oklch(0.62_0.008_75)]" />
        <rect x="12.5" y="90" width="7" height="12" rx="1.5" transform="rotate(32 16 96)" className="fill-[oklch(0.86_0.006_80)]" />
      </svg>
    </div>
  );
}

export const Levels = ({ playing }: { playing: boolean }) => (
  <span aria-hidden data-playing={playing} className="disc-levels flex h-3.5 items-end gap-0.5">
    {[0, 1, 2, 3, 4].map((i) => (
      <span key={i} className="h-full w-[3px] origin-bottom rounded-[1px] bg-(--accent-ink)" />
    ))}
  </span>
);
