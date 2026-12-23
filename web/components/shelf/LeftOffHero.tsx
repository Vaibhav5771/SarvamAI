import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClasses } from "@/components/auth/fields";
import {
  ANSWER_HI,
  CITED,
  Cited,
  GroundingChip,
  LEAD,
  QUESTION_HI,
  TAIL,
  hasDevanagari,
  indicProps,
} from "@/components/editorial/Editorial";
import { cn } from "@/lib/utils";

import { metaFor } from "./bookMeta";
import { openingLines, sliceAroundCited } from "./excerpt";
import type { Book, Hero, Progress, Turn } from "./useShelf";

/* "Where you left off": the sign-in page's editorial split, now holding
   the reader's own last page. Amber only ever marks a sentence the reader
   actually cited (or the labelled specimen on a first visit). */

const SPLIT = "border-b border-border lg:grid lg:min-h-[clamp(24rem,54vh,32rem)] lg:grid-cols-[55fr_45fr]";
const PAPER =
  "flex flex-col justify-between border-b border-paper-border bg-paper px-5 py-4 text-paper-foreground xs:px-7 xs:py-6 lg:border-r lg:border-b-0 lg:px-[clamp(2rem,5vw,5rem)] lg:py-[clamp(1.75rem,3.5vw,3rem)]";
const RUNNING_HEAD =
  "flex items-baseline justify-between gap-4 border-b border-paper-border pb-3 font-serif text-[0.6875rem] tracking-[0.14em] text-paper-muted uppercase xs:text-xs lg:pb-5";
const BODY =
  "my-4 max-w-book-narrow font-serif text-sm leading-relaxed line-clamp-3 xs:my-5 xs:line-clamp-4 xs:text-[0.975rem] lg:my-auto lg:line-clamp-none lg:py-8 lg:text-[clamp(1.0625rem,1.25vw,1.1875rem)] lg:leading-book";
const FOLIO =
  "hidden items-center justify-between border-t border-paper-border pt-4 font-serif text-[0.8125rem] text-paper-muted tabular-nums xs:flex";
const DARK = "flex flex-col justify-center px-5 py-7 xs:px-7 xs:py-8 lg:px-[clamp(1.5rem,4vw,3.25rem)] lg:py-10";
const EYEBROW = "font-serif text-xs tracking-[0.14em] text-muted-foreground uppercase";
const H2 =
  "font-serif text-[1.75rem] leading-[1.1] font-normal tracking-[-0.02em] xs:text-[2rem] lg:text-[clamp(2rem,3vw,2.75rem)]";
const LABEL = "text-[0.8125rem] text-muted-foreground";

const GROUNDINGS = ["from_book", "partial", "not_found"];

const delayed = { animationDelay: "var(--duration-stagger)" };

function askedLabel(ts: string) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  if (d.toDateString() === new Date().toDateString()) return "Asked today";
  return `Asked on ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long" }).format(d)}`;
}

export function LeftOffHero({ hero }: { hero: Hero }) {
  if (hero.kind === "pending") return <HeroSkeleton />;
  if (hero.kind === "none") return null;
  if (hero.kind === "first") return <FirstVisit book={hero.book} />;
  if (hero.kind === "bookmark") return <Bookmark book={hero.book} progress={hero.progress} page={hero.page} />;
  return <Returning book={hero.book} turn={hero.turn} page={hero.page} />;
}

function Returning({ book, turn, page }: { book: Book; turn: Turn; page: { text: string } | null }) {
  const meta = metaFor(book.title);
  const p = turn.pages[0] ?? null;
  const cited = turn.grounding === "from_book" ? turn.cited_sentence : null;
  const sliced = cited && page ? sliceAroundCited(page.text, cited) : null;
  const q = indicProps(turn.question);
  const a = indicProps(turn.answer);
  const when = askedLabel(turn.ts);

  let body: ReactNode;
  if (sliced) {
    body = (
      <>
        {sliced.lead}
        <Cited>{sliced.cited}</Cited>
        {sliced.tail}
      </>
    );
  } else if (cited) {
    body = <Cited>{cited}</Cited>;
  } else if (p && page?.text) {
    body = openingLines(page.text);
  } else {
    body = (
      <span lang={q.lang} className={cn("italic", hasDevanagari(turn.question) && "not-italic", q.className)}>
        {turn.question}
      </span>
    );
  }

  return (
    <section aria-labelledby="left-off-h" className={SPLIT}>
      <article aria-label={p ? `Page ${p} of ${book.title}` : book.title} className={cn(PAPER, "animate-page-in-left")}>
        <header className={RUNNING_HEAD}>
          <span className="truncate">{p ? `${book.title} · Page ${p}` : book.title}</span>
          {meta && <span className="hidden xs:inline">{meta.author}</span>}
          {p && <span className="xs:hidden">{p}</span>}
        </header>
        <p className={BODY}>{body}</p>
        {p && (
          <footer className={FOLIO}>
            <span>{meta ? `${meta.edition} · public domain` : "Project Gutenberg · public domain"}</span>
            <span>{p}</span>
          </footer>
        )}
      </article>

      <div className={cn(DARK, "animate-page-in-right")} style={delayed}>
        <div className="flex max-w-[26rem] flex-col gap-5">
          <p className={EYEBROW}>Where you left off</p>
          <div className="flex flex-col gap-2">
            <h2 id="left-off-h" className={H2}>
              {book.title}
            </h2>
            {meta && <p className="text-sm text-muted-foreground">{meta.author}</p>}
          </div>
          <hr className="border-border" />

          <div className="flex flex-col gap-1.5">
            <p className={LABEL}>You asked</p>
            <p lang={q.lang} className={cn("text-[1.0625rem] leading-snug", q.className)}>
              {turn.question}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className={LABEL}>The book answered</p>
            <p lang={a.lang} className={cn("line-clamp-4 font-serif text-[0.975rem] leading-relaxed", a.className)}>
              {turn.answer}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.8125rem] text-muted-foreground tabular-nums">
            {GROUNDINGS.includes(turn.grounding) && <GroundingChip grounding={turn.grounding} />}
            {p && <span>· p. {p}</span>}
            {when && <span>· {when}</span>}
          </div>

          {turn.turn_back && turn.replied === false && (
            <div className="flex flex-col gap-1.5 border-l border-border pl-4">
              <p className={LABEL}>The book asked you back</p>
              <p
                lang={indicProps(turn.turn_back).lang}
                className={cn(
                  "font-serif text-[1.0625rem] leading-relaxed",
                  hasDevanagari(turn.turn_back) ? indicProps(turn.turn_back).className : "italic",
                )}
              >
                {turn.turn_back}
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href={p ? `/read/${book.book_id}?page=${p}` : `/read/${book.book_id}`}
              className={cn(buttonClasses("primary"), "w-full xs:w-auto xs:px-5")}
            >
              {p ? `Open at page ${p}` : `Open ${book.title}`}
            </Link>
            <Link href="#shelf" className={cn(buttonClasses("quiet"), "hidden w-auto px-5 xs:inline-flex")}>
              All books
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The reader's real bookmark: the page they last had open, asked about or not. */
function Bookmark({ book, progress, page }: { book: Book; progress: Progress; page: { text: string } | null }) {
  const meta = metaFor(book.title);
  const p = progress.last_page;
  const percent = book.n_pages ? Math.round((progress.max_page / book.n_pages) * 100) : null;

  return (
    <section aria-labelledby="left-off-h" className={SPLIT}>
      <article aria-label={`Page ${p} of ${book.title}`} className={cn(PAPER, "animate-page-in-left")}>
        <header className={RUNNING_HEAD}>
          <span className="truncate">{`${book.title} · Page ${p}`}</span>
          {meta && <span className="hidden xs:inline">{meta.author}</span>}
          <span className="xs:hidden">{p}</span>
        </header>
        <p className={BODY}>{page?.text ? openingLines(page.text) : book.title}</p>
        <footer className={FOLIO}>
          <span>{meta ? `${meta.edition} · public domain` : "Project Gutenberg · public domain"}</span>
          <span>{p}</span>
        </footer>
      </article>

      <div className={cn(DARK, "animate-page-in-right")} style={delayed}>
        <div className="flex max-w-[26rem] flex-col gap-5">
          <p className={EYEBROW}>Where you left off</p>
          <div className="flex flex-col gap-2">
            <h2 id="left-off-h" className={H2}>
              {book.title}
            </h2>
            {meta && <p className="text-sm text-muted-foreground">{meta.author}</p>}
          </div>
          <hr className="border-border" />
          <p className="text-[0.9375rem] leading-ui text-muted-foreground tabular-nums">
            You stopped on page {p}
            {percent !== null && ` · ${percent}% of the way in`}.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href={`/read/${book.book_id}?page=${p}`} className={cn(buttonClasses("primary"), "w-full xs:w-auto xs:px-5")}>
              Open at page {p}
            </Link>
            <Link href="#shelf" className={cn(buttonClasses("quiet"), "hidden w-auto px-5 xs:inline-flex")}>
              All books
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function FirstVisit({ book }: { book: Book }) {
  return (
    <section aria-labelledby="left-off-h" className={SPLIT}>
      <article aria-label="A page of Meditations, as Smriti reads it" className={cn(PAPER, "animate-page-in-left")}>
        <header className={RUNNING_HEAD}>
          <span className="truncate">How Smriti answers · Meditations, p. 58</span>
          <span className="hidden xs:inline">Marcus Aurelius</span>
          <span className="xs:hidden">58</span>
        </header>
        <div className="lg:my-auto">
          <p className={cn(BODY, "lg:my-0")}>
            {LEAD}
            <Cited>{CITED}</Cited>
            {TAIL}
          </p>
          <div className="mt-6 mb-2 hidden max-w-book-narrow flex-col items-start gap-2.5 border-t border-paper-border pt-5 lg:flex">
            <p lang="hi" className="font-indic text-[0.8125rem] text-paper-muted">
              {QUESTION_HI}
            </p>
            <p lang="hi" className="font-indic text-[0.975rem] leading-indic">
              {ANSWER_HI}
            </p>
            <GroundingChip grounding="from_book" />
          </div>
        </div>
        <footer className={FOLIO}>
          <span>Casaubon translation · public domain</span>
          <span>58</span>
        </footer>
      </article>

      <div className={cn(DARK, "animate-page-in-right")} style={delayed}>
        <div className="flex max-w-[26rem] flex-col gap-5">
          <p className={EYEBROW}>Your first page</p>
          <h2 id="left-off-h" className={H2}>
            Open a book. <em>Ask it anything.</em>
          </h2>
          <p className="text-[0.9375rem] leading-ui text-muted-foreground">
            Select a sentence, then ask in Hindi or Marathi. The answer comes only from the page, and the sentence it
            came from lights up.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link href={`/read/${book.book_id}?page=58`} className={cn(buttonClasses("primary"), "w-full xs:w-auto xs:px-5")}>
              Open Meditations at page 58
            </Link>
            <Link href="#shelf" className={cn(buttonClasses("quiet"), "hidden w-auto px-5 xs:inline-flex")}>
              All books
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

const BAR = "rounded animate-pulse motion-reduce:animate-none";

export function HeroSkeleton() {
  return (
    <section aria-hidden className={SPLIT}>
      <div className={cn(PAPER, "gap-4")}>
        <span className={cn(BAR, "h-2.5 w-48 bg-paper-foreground/10")} />
        <div className="flex flex-col gap-3 lg:my-auto">
          <span className={cn(BAR, "h-3.5 w-full bg-paper-foreground/10")} />
          <span className={cn(BAR, "h-3.5 w-11/12 bg-paper-foreground/10")} />
          <span className={cn(BAR, "h-3.5 w-2/3 bg-paper-foreground/10")} />
        </div>
      </div>
      <div className={DARK}>
        <div className="flex max-w-[26rem] flex-col gap-3">
          <span className={cn(BAR, "h-8 w-56 bg-muted")} />
          <span className={cn(BAR, "h-3 w-3/4 bg-muted")} />
          <span className={cn(BAR, "h-3 w-1/2 bg-muted")} />
        </div>
      </div>
    </section>
  );
}
