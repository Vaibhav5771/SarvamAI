"use client";

import { useEffect, useState } from "react";

import PageFlip from "@/components/kokonutui/page-flip";
import type { Citation } from "@/components/answer/AnswerCard";
import { SelectionLayer } from "@/components/reader/SelectionLayer";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Page {
  page_no: number;
  source_page: string;
  text: string;
}

interface PageCanvasProps {
  bookId: string;
  title?: string;
  onSelect?: (selectedText: string) => void;
  onPageChange?: (pageNo: number) => void;
  /** Lights every located citation on its page; `activeCitation` is the full-chroma one. */
  citations?: Citation[];
  activeCitation?: number;
  /** Opens the book at this page. A new nonce jumps again. */
  jump?: { pageNo: number; nonce: number } | null;
}

export function PageCanvas({ bookId, title, onSelect, onPageChange, citations = [], activeCitation = 0, jump }: PageCanvasProps) {
  const { apiFetch } = useApi();
  const [pages, setPages] = useState<Page[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const statusRes = await apiFetch(`/books/${bookId}/status`);
        if (!statusRes.ok) throw new Error(`status ${statusRes.status}`);
        const status = await statusRes.json();

        const pagesRes = await apiFetch(`/books/${bookId}/pages?from=1&to=${status.pages_done}`);
        if (!pagesRes.ok) throw new Error(`pages ${pagesRes.status}`);
        const data = (await pagesRes.json()) as Page[];
        if (!cancelled) setPages(data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, bookId]);

  if (error) {
    return (
      <div className="flex w-full max-w-[28rem] flex-col items-center gap-2 rounded-lg border border-border bg-card p-8 text-center">
        <p className="font-serif text-[1.375rem]">This book didn&apos;t open.</p>
        <p className="text-sm text-muted-foreground">
          We couldn&apos;t reach its pages just now. Try again in a moment.
          <span className="sr-only"> {error}</span>
        </p>
      </div>
    );
  }

  if (!pages) return <BookSkeleton />;

  return (
    <PageFlip
      className="mx-auto"
      initialPage={jump ? pages.findIndex((page) => page.page_no === jump.pageNo) : 0}
      key={jump?.nonce ?? 0}
      pages={pages.map((page) => (
        <div className="flex size-full flex-col px-[8cqw] py-[7cqw]" key={page.page_no}>
          {/* Running head, as a printed book has. */}
          <p className="mb-[4cqw] shrink-0 truncate border-b border-paper-border pb-[2.5cqw] font-serif text-[2.4cqw] tracking-[0.18em] text-paper-muted uppercase">
            {title ?? "\u00a0"}
          </p>
          <div className="min-h-0 flex-1 overflow-hidden">
            <SelectionLayer
              text={page.text}
              onSelect={onSelect}
              highlights={citations.flatMap((c, i) =>
                c.page_no === page.page_no && c.start !== null && c.end !== null
                  ? [{ start: c.start, end: c.end, active: i === activeCitation }]
                  : [],
              )}
            />
          </div>
          <p className="mt-auto shrink-0 pt-[3cqw] text-center font-serif text-[2.6cqw] text-paper-muted tabular-nums">
            {page.source_page || page.page_no}
          </p>
        </div>
      ))}
      onSpreadChange={(spread) => {
        const index = Math.max(0, 2 * spread - 1);
        const pageNo = pages[index]?.page_no ?? pages[0]?.page_no;
        if (pageNo) onPageChange?.(pageNo);
      }}
    />
  );
}

/** Two blank sheets while the pages arrive, so the shell doesn't jump. */
function BookSkeleton() {
  const bar = "rounded bg-paper-foreground/10 animate-pulse motion-reduce:animate-none";
  return (
    <div aria-hidden className="flex w-full max-w-[52rem] flex-col items-center gap-5">
      <div className="flex aspect-[3/2] w-full gap-px">
        {[0, 1].map((side) => (
          <div
            key={side}
            className={cn(
              "flex h-full flex-1 flex-col gap-3 bg-paper p-8 ring-1 ring-paper-border",
              side === 0 ? "rounded-l-sm" : "rounded-r-sm",
            )}
          >
            <span className={cn(bar, "h-2 w-32")} />
            <span className={cn(bar, "mt-4 h-3 w-full")} />
            <span className={cn(bar, "h-3 w-11/12")} />
            <span className={cn(bar, "h-3 w-full")} />
            <span className={cn(bar, "h-3 w-10/12")} />
            <span className={cn(bar, "h-3 w-full")} />
            <span className={cn(bar, "mt-auto h-2 w-8 self-center")} />
          </div>
        ))}
      </div>
      <span className="sr-only" role="status">
        Opening the book…
      </span>
    </div>
  );
}
