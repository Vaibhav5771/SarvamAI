import Link from "next/link";

import { UnderstoodChip, indicProps } from "@/components/editorial/Editorial";
import { cn } from "@/lib/utils";

import type { Fact } from "./useShelf";

/** The memory list: the newest things the reader has shown they understood.
 *  No dates (memory rows have none) and no counts. */
export function UnderstoodList({ facts, anyTurns, container }: { facts: Fact[]; anyTurns: boolean | null; container: string }) {
  if (facts.length === 0 && anyTurns !== true) return null;

  return (
    <section aria-labelledby="und-h" className={cn(container, "pb-16")}>
      <div className="border-t border-border pt-10 lg:grid lg:grid-cols-[16rem_1fr] lg:gap-12">
        <div>
          <h2 id="und-h" className="font-serif text-[1.375rem] font-normal tracking-[-0.015em]">
            What you&apos;ve understood
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">In your own words, kept with the page it came from.</p>
        </div>

        {facts.length === 0 ? (
          <p className="mt-6 font-serif text-[1.0625rem] leading-book text-muted-foreground lg:mt-0">
            When you answer the book back, what you understood gathers here.
          </p>
        ) : (
          <ul className="mt-6 divide-y divide-border border-y border-border lg:mt-0">
            {facts.map((f, i) => {
              const ind = indicProps(f.fact);
              return (
                <li key={`${f.book_id}-${f.id ?? i}`}>
                  <Link
                    href={f.page ? `/read/${f.book_id}?page=${f.page}` : `/read/${f.book_id}`}
                    className="group grid gap-1.5 rounded-sm py-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background xs:grid-cols-[1fr_auto] xs:items-baseline xs:gap-6"
                  >
                    <span
                      lang={ind.lang}
                      className={cn(
                        "line-clamp-3 font-serif text-[1.0625rem] leading-book decoration-border underline-offset-[3px] group-hover:underline",
                        ind.className,
                      )}
                    >
                      {f.fact}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="font-serif text-xs tracking-[0.14em] text-muted-foreground uppercase tabular-nums">
                        {f.page ? `${f.title} · p. ${f.page}` : f.title}
                      </span>
                      <UnderstoodChip />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
