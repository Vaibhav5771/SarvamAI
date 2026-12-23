import type { ReactNode } from "react";

import type { Grounding } from "@/components/answer/AnswerCard";
import { cn } from "@/lib/utils";

/* Editorial primitives shared by the auth pages and the shelf: the
   wordmark, the cited-sentence mark (the only amber, spec 0001), and the
   grounding chips, which always carry an icon and text, never colour alone. */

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

/** The sentence an answer came from: a wash plus a margin rule. */
export function Cited({ children }: { children: ReactNode }) {
  return (
    <mark className="border-l-[3px] border-citation-rule bg-citation py-[0.12em] pr-[0.4em] pl-[0.55em] text-paper-foreground [box-decoration-break:clone]">
      {children}
    </mark>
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

const CHIP = "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium";

/** Colour plus icon plus text, never colour alone. `label` overrides the
 *  wording for states that share a tone, such as the turn-back verdict. */
export function GroundingChip({ grounding, label }: { grounding: Grounding; label?: string }) {
  if (grounding === "from_book")
    return (
      <span className={`${CHIP} bg-grounded text-grounded-foreground`}>
        <CheckIcon />
        {label ?? "from the book"}
      </span>
    );
  if (grounding === "partial")
    return (
      <span className={`${CHIP} bg-partial text-partial-foreground`}>
        <HalfIcon />
        {label ?? "partly supported"}
      </span>
    );
  return (
    <span className={`${CHIP} bg-withheld text-withheld-foreground`}>
      <ShieldIcon />
      {label ?? "not in this book"}
    </span>
  );
}

export function UnderstoodChip({ count }: { count?: number }) {
  return (
    <span className={`${CHIP} bg-grounded text-grounded-foreground`}>
      <CheckIcon />
      {count === undefined ? "understood" : `${count} understood`}
    </span>
  );
}

/** Devanagari text gets the Indic face and leading. Language isn't
 *  persisted, so Marathi is labelled hi too; Hindi voices read it fine. */
export const hasDevanagari = (s: string) => /[\u0900-\u097F]/.test(s);

export function indicProps(s: string) {
  return hasDevanagari(s) ? { lang: "hi", className: "font-indic leading-indic" } : { className: "" };
}

/* The specimen page: verbatim from the shelf's copy of Meditations
   (Gutenberg 2680, Casaubon translation, Book IV, page 58). */
export const LEAD =
  "They seek for themselves private retiring places, as country villages, the sea-shore, mountains; yea thou thyself art wont to long much after such places. ";
export const CITED =
  "At what time soever thou wilt, it is in thy power to retire into thyself, and to be at rest, and free from all businesses.";
export const TAIL = " A man cannot any whither retire better than to his own soul.";
export const QUESTION_HI = "क्या शांति पाने के लिए कहीं दूर जाना ज़रूरी है?";
export const ANSWER_HI = "मार्कस कहते हैं कि जब चाहें, हम अपने भीतर लौटकर शांत हो सकते हैं। यह हमारे अपने वश में है।";
