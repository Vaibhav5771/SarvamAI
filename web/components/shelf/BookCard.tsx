import Link from "next/link";

import { UnderstoodChip } from "@/components/editorial/Editorial";
import { cn } from "@/lib/utils";

import type { Treatment } from "./bookMeta";
import type { BookStats, ShelfBook } from "./useShelf";

/* A typographic cover on paper: no cover art exists, so each title gets a
   treatment instead. No per-book colour, no amber, no teal on covers. */

const STAGE =
  "relative pb-3 perspective-distant after:absolute after:-inset-x-2.5 after:bottom-0 after:h-px after:bg-border xs:after:-inset-x-4 md:after:-inset-x-3 lg:after:-inset-x-4";
const COVER_SIZE = "relative mx-auto aspect-[2/3] w-full max-w-[17rem] md:max-w-[15rem]";
const PULSE = "animate-pulse motion-reduce:animate-none";

function Title({ title, treatment }: { title: string; treatment: Treatment }) {
  switch (treatment) {
    case "italic":
      return <span className="italic">{title}</span>;
    case "caps":
      return <span className="text-[0.85em] font-medium tracking-[0.06em] uppercase">{title}</span>;
    case "initial":
      return (
        <>
          <span className="mb-1 block text-[2.6em] leading-none">{title[0]}</span>
          {title.slice(1)}
        </>
      );
    case "roman":
      return <span className="font-semibold">{title}</span>;
    default:
      return <>{title}</>;
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Activity({ stats, pages }: { stats: BookStats; pages: number }) {
  if (stats.state === "loading") return <span aria-hidden className={cn("block h-3 w-24 rounded bg-muted", PULSE)} />;
  if (stats.state === "failed") return <>{plural(pages, "page", "pages")}</>;
  if (stats.questions === 0) return <>No questions yet · {plural(pages, "page", "pages")}</>;
  const count = stats.capped ? "100+ questions" : plural(stats.questions, "question", "questions");
  return <>{stats.lastPage ? `Last asked on p. ${stats.lastPage} · ${count}` : count}</>;
}

export function BookCard({ book, index }: { book: ShelfBook; index: number }) {
  const { meta, stats } = book;
  const upload = book.source === "upload";
  return (
    <li className="animate-page-in-right" style={{ animationDelay: `calc(var(--duration-stagger) * ${index + 2})` }}>
      <Link
        href={`/read/${book.book_id}`}
        className="group block rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
      >
        <div className={STAGE}>
          <div
            aria-hidden
            className={cn(
              COVER_SIZE,
              "overflow-hidden rounded-l-[2px] rounded-r-sm bg-paper text-paper-foreground book-shadow transform-3d",
              "transition-[translate,rotate,box-shadow] duration-[var(--duration-base)] ease-reader",
              "group-hover:-translate-y-0.5 group-hover:book-shadow-lift group-focus-visible:-translate-y-0.5 motion-safe:group-hover:-rotate-y-3",
            )}
          >
            <span className="absolute inset-y-0 left-0 w-2 border-r border-paper-border bg-paper-foreground/5 xs:w-2.5" />
            <div className="flex h-full flex-col py-4 pr-4 pl-5 xs:py-5 xs:pr-5 xs:pl-6">
              <span className="truncate border-b border-paper-border pb-2.5 font-serif text-[0.6875rem] tracking-[0.14em] text-paper-muted uppercase">
                {meta?.author ?? (upload ? "Your upload" : "Project Gutenberg")}
              </span>
              <span className="my-auto font-serif text-[1.125rem] leading-[1.08] tracking-[-0.02em] text-balance xs:text-[clamp(1.25rem,2.1vw,1.75rem)]">
                <Title title={book.title} treatment={meta?.treatment ?? "plain"} />
                <span className="mt-3 block text-sm text-paper-muted">❧</span>
              </span>
              <span className="flex justify-between border-t border-paper-border pt-2.5 font-serif text-[0.6875rem] text-paper-muted tabular-nums">
                <span>{upload ? "Upload" : meta ? `Gutenberg ${meta.gutenbergId}` : ""}</span>
                <span>{book.n_pages} pp</span>
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-1">
          <span className="font-serif text-[0.975rem] leading-snug text-foreground underline decoration-transparent underline-offset-[3px] transition-colors duration-[var(--duration-fast)] group-hover:decoration-border">
            {book.title}
          </span>
          {meta && <span className="text-[0.8125rem] text-muted-foreground">{meta.author}</span>}
          <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
            <Activity stats={stats} pages={book.n_pages} />
          </span>
          {book.progress && book.n_pages > 0 && (
            <span className="mt-1 flex items-center gap-2 text-[0.8125rem] text-muted-foreground tabular-nums">
              <span aria-hidden className="h-px w-16 bg-border">
                <span
                  className="block h-px bg-foreground/70"
                  style={{ width: `${Math.min(100, (book.progress.max_page / book.n_pages) * 100)}%` }}
                />
              </span>
              Page {book.progress.last_page} of {book.n_pages}
            </span>
          )}
          {stats.state === "ok" && stats.understood > 0 && (
            <span className="mt-1.5">
              <UnderstoodChip count={stats.understood} />
            </span>
          )}
        </div>
      </Link>
    </li>
  );
}

export function BookCardSkeleton() {
  return (
    <li aria-hidden>
      <div className={STAGE}>
        <div className={cn(COVER_SIZE, "rounded-sm bg-muted", PULSE)} />
      </div>
      <div className={cn("mt-4 h-3 w-3/4 rounded bg-muted", PULSE)} />
      <div className={cn("mt-2 h-3 w-1/2 rounded bg-muted", PULSE)} />
    </li>
  );
}
