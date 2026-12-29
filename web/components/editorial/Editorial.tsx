import type { Grounding } from "@/components/answer/AnswerCard";
import { scriptOf } from "@/lib/languages";
import { cn } from "@/lib/utils";

/* Editorial primitives shared by the auth pages and the hall: the wordmark,
   and the grounding chips, which always carry an icon and text, never colour
   alone. */

export type { Grounding };

export function Wordmark({ size = "md", className = "" }: { size?: "sm" | "md"; className?: string }) {
  const sm = size === "sm";
  return (
    <div className={cn("flex items-baseline", sm ? "gap-2" : "gap-2.5", className)}>
      <span className={`font-serif leading-none font-medium tracking-[-0.015em] ${sm ? "text-lg" : "text-[1.625rem]"}`}>
        Smriti
      </span>
      <span lang="hi" className={`font-indic leading-indic text-muted-foreground ${sm ? "text-sm" : "text-[1.0625rem]"}`}>
        स्मृति
      </span>
    </div>
  );
}

export function CheckIcon({ className = "size-3" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 8.5l3 3 7-7" />
    </svg>
  );
}

function HalfIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-3">
      <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M8 2l5 2v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z" />
    </svg>
  );
}

const CHIP = "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium";

/** Colour plus icon plus text, never colour alone. `label` overrides the
 *  wording for states that share a tone, such as the turn-back verdict. */
export function GroundingChip({ grounding, label }: { grounding: Grounding; label?: string }) {
  if (grounding === "from_book")
    return (
      <span className={`${CHIP} bg-grounded/15 text-grounded`}>
        <CheckIcon />
        {label ?? "From the book"}
      </span>
    );
  if (grounding === "partial")
    return (
      <span className={`${CHIP} bg-partial/15 text-partial`}>
        <HalfIcon />
        {label ?? "Partly supported"}
      </span>
    );
  return (
    <span className={`${CHIP} bg-withheld/20 text-foreground`}>
      <ShieldIcon />
      {label ?? "Not in this book"}
    </span>
  );
}

export function UnderstoodChip({ count }: { count?: number }) {
  return (
    <span className={`${CHIP} bg-grounded/15 text-grounded`}>
      <CheckIcon />
      {count === undefined ? "Understood" : `${count} understood`}
    </span>
  );
}

/** Text in an Indian script gets the Indic face and leading, and its language by its letters. Marathi is
 *  labelled hi, as they share a script; Hindi voices read it fine. */
export function indicProps(s: string) {
  const lang = scriptOf(s);
  return lang ? { lang, className: "font-indic leading-indic" } : { className: "" };
}
