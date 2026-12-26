"use client";

import { TextLink } from "@/components/auth/fields";
import { cn } from "@/lib/utils";

import { BookCard, BookCardSkeleton } from "./BookCard";
import { KeptList } from "./KeptList";
import { HeroSkeleton, LeftOffHero } from "./LeftOffHero";
import { ShelfNotice } from "./ShelfNotice";
import { UnderstoodList } from "./UnderstoodList";
import { useShelf, type ShelfBook } from "./useShelf";

const CONTAINER = "mx-auto w-full max-w-[90rem] px-5 xs:px-7 lg:px-[clamp(2rem,5vw,5rem)]";
const GRID =
  "mt-8 grid grid-cols-2 gap-x-5 gap-y-10 xs:mt-10 xs:gap-x-8 xs:gap-y-12 md:grid-cols-4 md:gap-x-6 lg:gap-x-8 lg:gap-y-14";

function ShelfSection({
  books,
  partialFailure,
  onRetry,
}: {
  books: ShelfBook[] | null;
  partialFailure?: boolean;
  onRetry?: () => void;
}) {
  return (
    <section id="shelf" aria-labelledby="shelf-h" className={cn(CONTAINER, "scroll-mt-20 pt-10 pb-12 xs:pt-12 lg:pt-16")}>
      <div className="flex items-baseline justify-between border-b border-border pb-4 font-serif text-xs tracking-[0.14em] text-muted-foreground uppercase">
        <span>The shelf</span>
        {books && <span className="tabular-nums">{books.length === 1 ? "1 book" : `${books.length} books`}</span>}
      </div>
      <h2 id="shelf-h" className="mt-6 font-serif text-[clamp(1.75rem,2.6vw,2.25rem)] leading-tight font-normal tracking-[-0.015em]">
        Your shelf. <em>Ask any of them.</em>
      </h2>
      {partialFailure && (
        <p className="mt-3 text-[0.8125rem] text-muted-foreground">
          Some of your notes didn&apos;t load. <TextLink onClick={onRetry}>Try again</TextLink>
        </p>
      )}
      <ul className={GRID}>
        {books
          ? books.map((book, i) => <BookCard key={book.book_id} book={book} index={i} />)
          : Array.from({ length: 4 }, (_, i) => <BookCardSkeleton key={i} />)}
      </ul>
    </section>
  );
}

export function ShelfView() {
  const { state, retry } = useShelf();

  return (
    <div className="dark flex flex-1 flex-col bg-background text-foreground">
      <h1 className="sr-only">Your shelf</h1>

      {state.kind === "loading" && (
        <main aria-busy="true">
          <span role="status" className="sr-only">
            Opening your shelf…
          </span>
          <HeroSkeleton />
          <ShelfSection books={null} />
        </main>
      )}

      {state.kind === "error" && (
        <main>
          <ShelfNotice kind={state.reason} status={state.status} onRetry={retry} />
        </main>
      )}

      {state.kind === "ready" && state.books.length === 0 && (
        <main>
          <ShelfNotice kind="empty" />
        </main>
      )}

      {state.kind === "ready" && state.books.length > 0 && (
        <main>
          <LeftOffHero hero={state.hero} />
          <ShelfSection books={state.books} partialFailure={state.partialFailure} onRetry={retry} />
          <KeptList container={CONTAINER} />
          <UnderstoodList facts={state.facts} anyTurns={state.anyTurns} container={CONTAINER} />
          <footer className={CONTAINER}>
            <div className="flex justify-between border-t border-border py-5 font-serif text-[0.8125rem] text-muted-foreground">
              <span>Texts from Project Gutenberg · public domain</span>
              <span>Smriti</span>
            </div>
          </footer>
        </main>
      )}
    </div>
  );
}
