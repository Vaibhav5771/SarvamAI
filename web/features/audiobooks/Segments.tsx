"use client";

import { MotionConfig, motion } from "motion/react";
import { type ReactNode, useId } from "react";

import { cn } from "@/lib/utils";

type Option<T> = { value: T; label: ReactNode; /** for a screen reader, when the label is short */ name?: string; className?: string };
type Props<T> = { label: string; options: Option<T>[]; value: T; onChange: (value: T) => void; className?: string; /** the button's own size */ button?: string };

/** A row of choices with one highlight that glides to the chosen one, after Kokonut UI's Smooth Tab. */
export function Segments<T extends string | number | null>({ label, options, value, onChange, className, button }: Props<T>) {
  const id = useId();
  return (
    <MotionConfig reducedMotion="user">
      <div role="group" aria-label={label} className={cn("flex w-max rounded-full border border-white/10 bg-white/6 p-0.5", className)}>
        {options.map((o) => (
          <button
            key={o.value ?? "all"}
            type="button"
            aria-pressed={o.value === value}
            aria-label={o.name}
            onClick={() => o.value !== value && onChange(o.value)}
            className={cn("relative h-8 shrink-0 cursor-pointer rounded-full px-3 text-[0.8125rem] whitespace-nowrap text-muted-foreground outline-none transition-colors duration-[var(--duration-base)] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:text-primary-foreground", button, o.className)}
          >
            {o.value === value && <motion.span aria-hidden layoutId={id} transition={{ type: "spring", stiffness: 420, damping: 38 }} className="absolute inset-0 rounded-full bg-primary" />}
            <span className="relative">{o.label}</span>
          </button>
        ))}
      </div>
    </MotionConfig>
  );
}
