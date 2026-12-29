"use client";

/**
 * @author: @dorianbaffier (Stay Picker), made into a calendar for one day here
 * @description: Calendar
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 *
 * Kokonut UI has no plain calendar. This is its Stay Picker without nights and prices: the same round days and the same
 * turning of the month. Its Wheel Picker takes the place of the month when somebody goes far back, to a birthday.
 */

import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

import WheelPicker, { type WheelColumn } from "@/components/kokonutui/wheel-picker";
import { cn } from "@/lib/utils";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const DAY_MS = 86_400_000;
const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ROW = 38;
const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
// As variants, so the month that leaves reads the newest direction too.
const MONTH_SLIDE = {
  enter: (direction: number) => ({ opacity: 0, x: 16 * direction }),
  rest: { opacity: 1, x: 0 },
  exit: (direction: number) => ({ opacity: 0, x: -16 * direction }),
};
const ICON =
  "flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none transition-colors duration-150 hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

/** Days since 1970, so weeks can cross months. */
const dayOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
const isoOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);
const long = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

type Props = {
  /** all as YYYY-MM-DD: the chosen day, the one it opens at, and the first and last there are */
  value: string | null;
  opening: string;
  min: string;
  max: string;
  onChoose: (iso: string) => void;
  className?: string;
};

export default function Calendar({ value, opening, min, max, onChoose, className }: Props) {
  const still = Boolean(useReducedMotion());
  const [first0, last0] = [dayOf(min), dayOf(max)];
  const chosen = value === null ? null : dayOf(value);
  const [at, setAt] = useState(() => chosen ?? dayOf(opening)); // the day the keyboard is on; its month is the one shown
  const [direction, setDirection] = useState(1);
  const [far, setFar] = useState(false); // choosing month and year on the wheels
  const root = useRef<HTMLDivElement>(null);
  const follow = useRef(true); // the keyboard's place moves with the day, as when it opens

  const date = new Date(at * DAY_MS);
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth()];
  const first = Date.UTC(year, month, 1) / DAY_MS;
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = (new Date(first * DAY_MS).getUTCDay() + 6) % 7;

  const go = (day: number) => {
    const next = Math.min(last0, Math.max(first0, day));
    if (next < first || next >= first + count) setDirection(next < first ? -1 : 1);
    setAt(next);
  };
  /** The same day of another month, or its last. */
  const turnTo = (y: number, m: number) => go(Date.UTC(y, m, Math.min(date.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) / DAY_MS);

  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    root.current?.querySelector<HTMLElement>(`[data-month="${year}-${month}"] [data-day="${at}"]`)?.focus({ preventScroll: true });
  }, [at, year, month]);

  const onKeyDown = (e: KeyboardEvent) => {
    const by = STEP[e.key];
    if (by) go(at + by);
    else if (e.key === "PageUp" || e.key === "PageDown") turnTo(year, month + (e.key === "PageUp" ? -1 : 1));
    else return;
    e.preventDefault();
    follow.current = true;
  };

  const columns = useMemo((): WheelColumn[] => {
    const [from, to] = [Number(min.slice(0, 4)), Number(max.slice(0, 4))];
    return [
      { id: "month", label: "Month", loop: true, className: "w-32", options: MONTHS.map((label, i) => ({ value: String(i), label })) },
      { id: "year", label: "Year", className: "w-20", options: Array.from({ length: to - from + 1 }, (_, i) => ({ value: String(from + i), label: String(from + i) })) },
    ];
  }, [min, max]);

  const fade = { duration: still ? 0 : 0.18, ease: EASE_OUT };
  const key = `${year}-${month}`;
  return (
    <div ref={root} data-own-keys role="group" aria-label="Calendar" className={cn("w-full select-none overflow-hidden", className)}>
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-expanded={far}
          title={far ? "Back to the days" : "Choose month and year"}
          onClick={() => setFar(!far)}
          className="-ml-1 inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-sm font-medium outline-none transition-colors duration-150 hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span aria-live="polite">
            {MONTHS[month]} {year}
          </span>
          <ChevronDown aria-hidden className={cn("size-3.5 transition-transform duration-200 motion-reduce:transition-none", far && "rotate-180")} />
        </button>
        {!far && (
          <div className="flex gap-0.5">
            <button type="button" aria-label="Previous month" disabled={first <= first0} onClick={() => turnTo(year, month - 1)} className={ICON}>
              <ChevronLeft aria-hidden className="size-4" />
            </button>
            <button type="button" aria-label="Next month" disabled={first + count > last0} onClick={() => turnTo(year, month + 1)} className={ICON}>
              <ChevronRight aria-hidden className="size-4" />
            </button>
          </div>
        )}
      </div>

      {far ? (
        <>
          <WheelPicker columns={columns} label="Month and year" value={{ month: String(month), year: String(year) }} onValueChange={(v) => turnTo(Number(v.year), Number(v.month))} className="border-0 bg-transparent dark:bg-transparent" />
          <button type="button" onClick={() => setFar(false)} className="mx-auto mt-1 block min-h-9 cursor-pointer rounded-full bg-primary px-5 text-[0.8125rem] text-primary-foreground outline-none transition-colors duration-150 hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring">
            Choose the day
          </button>
        </>
      ) : (
        <>
          <div aria-hidden className="mt-1.5 grid grid-cols-7 text-center text-[0.6875rem] text-muted-foreground">
            {WEEKDAYS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          {/* Six weeks high always, so nothing below it jumps when the month turns. */}
          <div className="relative mt-1" style={{ height: 6 * ROW }}>
            <AnimatePresence custom={direction} initial={false} mode="popLayout">
              <motion.div key={key} data-month={key} custom={direction} variants={MONTH_SLIDE} initial="enter" animate="rest" exit="exit" transition={fade} className="absolute inset-x-0 top-0 grid grid-cols-7" onKeyDown={onKeyDown}>
                {Array.from({ length: count }, (_, i) => {
                  const day = first + i;
                  return (
                    <button
                      key={day}
                      type="button"
                      data-day={day}
                      disabled={day < first0 || day > last0}
                      tabIndex={day === at ? 0 : -1}
                      aria-label={long.format(day * DAY_MS)}
                      aria-pressed={day === chosen}
                      onClick={() => onChoose(isoOf(day))}
                      style={{ height: ROW, gridColumnStart: i ? undefined : lead + 1 }}
                      className="group flex cursor-pointer items-center justify-center outline-none disabled:pointer-events-none disabled:opacity-30"
                    >
                      <span className="flex size-9 items-center justify-center rounded-full text-[0.8125rem] tabular-nums transition-colors duration-150 group-hover:bg-foreground/10 group-focus-visible:ring-2 group-focus-visible:ring-ring group-aria-pressed:bg-primary group-aria-pressed:font-medium group-aria-pressed:text-primary-foreground">
                        {i + 1}
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>
        </>
      )}
    </div>
  );
}
