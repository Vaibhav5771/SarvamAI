"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import type { Audiobook } from "./catalogue";
import { paintCover } from "./paintCover";

const [W, H] = [480, 720];

/** A book's cover, as the hall has it on its shelves. */
export function Cover({ book, className }: { book: Audiobook; className?: string }) {
  const self = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = self.current?.getContext("2d");
    if (!c) return;
    let gone = false;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-literata").trim() || "serif";
    const draw = () => {
      if (gone) return;
      paintCover(c, W, H, book, family);
    };
    draw();
    document.fonts.load(`600 64px ${family}`).then(draw, () => {});
    return () => {
      gone = true;
    };
  }, [book]);
  return <canvas ref={self} width={W} height={H} aria-hidden className={cn("aspect-2/3 rounded-[3%/2%] shadow-[0_14px_30px_-10px_rgb(0_0_0/0.75)]", className)} />;
}
