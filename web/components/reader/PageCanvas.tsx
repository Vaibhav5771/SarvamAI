"use client";

import { useEffect, useState } from "react";

import PageFlip from "@/components/kokonutui/page-flip";
import { SelectionLayer } from "@/components/reader/SelectionLayer";
import { useApi } from "@/lib/api";

interface Page {
  page_no: number;
  source_page: string;
  text: string;
}

interface Citation {
  page_no: number;
  text: string;
}

interface PageCanvasProps {
  bookId: string;
  onSelect?: (selectedText: string) => void;
  onPageChange?: (pageNo: number) => void;
  /** Lights the cited sentence up on its page (B1/P5) — only takes effect
   * once the user flips to that page, since page-flip has no API to jump
   * to a page from outside; see PageCanvas's note in the P5 commit. */
  citation?: Citation | null;
}

export function PageCanvas({ bookId, onSelect, onPageChange, citation }: PageCanvasProps) {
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

        const pagesRes = await apiFetch(
          `/books/${bookId}/pages?from=1&to=${status.pages_done}`,
        );
        if (!pagesRes.ok) throw new Error(`pages ${pagesRes.status}`);
        const data = (await pagesRes.json()) as Page[];
        if (!cancelled) setPages(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, bookId]);

  if (error) {
    return <p className="text-destructive">Failed to load the book: {error}</p>;
  }
  if (!pages) {
    return <p className="text-muted-foreground">Loading…</p>;
  }

  return (
    <PageFlip
      className="mx-auto"
      pages={pages.map((page) => (
        <div
          className="flex size-full flex-col px-[8cqw] py-[9cqw]"
          key={page.page_no}
        >
          <SelectionLayer
            text={page.text}
            onSelect={onSelect}
            highlightText={citation?.page_no === page.page_no ? citation.text : undefined}
          />
          <p className="mt-auto pt-[4cqw] text-center text-[2.8cqw] text-zinc-400 tabular-nums">
            {page.page_no}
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
