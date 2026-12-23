import type { ReactNode } from "react";

import { ANSWER_HI, CITED, Cited, GroundingChip, LEAD, QUESTION_HI, TAIL, Wordmark } from "@/components/editorial/Editorial";

/* The editorial split. Left: a page of Meditations on paper, with one
   sentence cited the way the reader cites it. Right: the form on the dark
   shell. The cited sentence is the only amber on screen (spec 0001).

   The passage is verbatim from the copy on the shelf (Gutenberg 2680,
   Casaubon translation, Book IV, page 58), so the page shows what the
   product actually does rather than a stock quote. */

/** ≥1024px: the full page, with running head, folio and the answer. */
function BookPage() {
  return (
    <section
      aria-label="A page of Meditations, as Smriti reads it"
      className="hidden flex-col justify-between border-r border-paper-border bg-paper px-[clamp(2rem,5vw,5rem)] py-[clamp(2rem,4.5vw,4.25rem)] text-paper-foreground lg:flex"
    >
      <header className="flex items-baseline justify-between border-b border-paper-border pb-5 font-serif text-xs tracking-[0.14em] text-paper-muted uppercase">
        <span>Meditations · The Fourth Book</span>
        <span>Marcus Aurelius</span>
      </header>

      <div className="my-auto max-w-[54ch] py-[clamp(2rem,5vh,4rem)]">
        <p className="mb-8 font-serif text-[clamp(2.1rem,3.4vw,3.15rem)] leading-[1.14] tracking-[-0.02em]">
          Ask the book. <em>In your language.</em>
        </p>

        <p className="max-w-book-narrow font-serif text-[clamp(1.0625rem,1.25vw,1.1875rem)] leading-book">
          {LEAD}
          <Cited>{CITED}</Cited>
          {TAIL}
        </p>

        <div className="mt-8 flex max-w-book-narrow flex-col items-start gap-2.5 border-t border-paper-border pt-5">
          <p className="text-[0.8125rem] text-paper-muted">
            <span lang="hi" className="font-indic">{QUESTION_HI}</span>
          </p>
          <p lang="hi" className="font-indic text-[0.975rem] leading-indic">
            {ANSWER_HI}
          </p>
          <GroundingChip grounding="from_book" />
        </div>
      </div>

      <footer className="flex items-center justify-between border-t border-paper-border pt-4 font-serif text-[0.8125rem] text-paper-muted">
        <span>Casaubon translation · public domain</span>
        <span>58</span>
      </footer>
    </section>
  );
}

/** 520–1024px: a short band, headline and the cited sentence only. */
function BookBand() {
  return (
    <div aria-hidden className="hidden border-b border-paper-border bg-paper px-7 py-5 text-paper-foreground xs:block lg:hidden">
      <p className="mb-2.5 font-serif text-2xl leading-tight tracking-[-0.02em]">
        Ask the book. <em>In your language.</em>
      </p>
      <p className="font-serif text-[0.975rem] leading-relaxed">
        <mark className="border-l-[3px] border-citation-rule bg-citation px-2 py-0.5 text-paper-foreground [box-decoration-break:clone]">
          {CITED}
        </mark>
      </p>
    </div>
  );
}

/** <520px: a thin strip, wordmark plus the cited sentence. */
function BookStrip() {
  return (
    <div aria-hidden className="border-b border-paper-border bg-paper px-5 py-3.5 text-paper-foreground xs:hidden">
      <div className="mb-1.5 flex items-baseline gap-2">
        <span className="font-serif text-lg font-medium">Smriti</span>
        <span className="font-indic text-sm leading-indic text-paper-muted">स्मृति</span>
      </div>
      <p className="border-l-[3px] border-citation-rule bg-citation px-2.5 py-1 font-serif text-sm leading-normal">
        {CITED}
      </p>
    </div>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="dark flex min-h-dvh flex-1 flex-col bg-background text-foreground lg:grid lg:grid-cols-[55fr_45fr]">
      <BookPage />
      <BookBand />
      <BookStrip />
      <main className="flex flex-1 flex-col items-center justify-center px-5 pt-7 pb-16 xs:px-7 xs:pt-10 lg:px-[clamp(1.5rem,4vw,3.25rem)] lg:py-14">
        <div className="w-full max-w-[24.5rem]">
          <Wordmark className="mb-6 hidden xs:flex lg:mb-9" />
          {children}
        </div>
      </main>
    </div>
  );
}
