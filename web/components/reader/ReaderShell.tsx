"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { Citation } from "@/components/answer/AnswerCard";
import { AccountMenu } from "@/components/editorial/AccountMenu";
import { ConversationRail } from "@/components/rails/ConversationRail";
import { HistoryRail } from "@/components/rails/HistoryRail";
import { PageCanvas } from "@/components/reader/PageCanvas";
import { Sheet } from "@/components/reader/Sheet";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/utils";

/* The reader: book in the middle, what you asked on the left, the
   conversation on the right (docs/core.md, decision 13). Below 1024px the
   rails leave the page and slide over it instead, so the book keeps the
   width it needs to stay readable.

   Each rail is mounted once and once only — a second, hidden copy would be
   a second microphone and a second audio player. */

const RAIL_BUTTON =
  "cursor-pointer rounded-full border border-border px-3 py-1 font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase outline-none transition-colors duration-[var(--duration-fast)] hover:border-input hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** True once the viewport is at the three-column width. */
function useWideLayout() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const apply = () => setWide(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return wide;
}

export function ReaderShell({ bookId, startPage }: { bookId: string; startPage: number | null }) {
  const { apiFetch } = useApi();
  const wide = useWideLayout();
  const [title, setTitle] = useState<string | null>(null);
  const [selectedText, setSelectedText] = useState<string | null>(null);
  const [atPage, setAtPage] = useState<number | null>(startPage);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [activeCitation, setActiveCitation] = useState(0);
  const [jump, setJump] = useState<{ pageNo: number; nonce: number } | null>(
    startPage ? { pageNo: startPage, nonce: 1 } : null,
  );
  const [activity, setActivity] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch("/books")
      .then((res) => (res.ok ? res.json() : null))
      .then((books: { book_id: number; title: string }[] | null) => {
        if (cancelled || !books) return;
        setTitle(books.find((b) => String(b.book_id) === String(bookId))?.title ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [apiFetch, bookId]);

  // Reopen where the reader last was (an explicit ?page= wins). Saving waits
  // until the bookmark has been read, so opening at page 1 can never
  // overwrite where the reader actually was.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function restore() {
      try {
        const res = await apiFetch(`/books/${bookId}/progress`);
        const saved = res.ok ? ((await res.json()) as { last_page: number } | null) : null;
        if (!cancelled && saved && !startPage) {
          setJump({ pageNo: saved.last_page, nonce: 1 });
          setAtPage(saved.last_page);
        }
      } catch {
        // No bookmark is fine: the book simply opens at the start.
      }
      if (!cancelled) setRestored(true);
    }
    void restore();
    return () => {
      cancelled = true;
    };
    // startPage is fixed for the life of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiFetch, bookId]);

  useEffect(() => {
    if (!restored || !atPage) return;
    const timer = setTimeout(() => {
      void apiFetch(`/books/${bookId}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: atPage }),
      }).catch(() => undefined);
    }, 800);
    return () => clearTimeout(timer);
  }, [apiFetch, atPage, bookId, restored]);

  function jumpTo(pageNo: number) {
    setJump((previous) => ({ pageNo, nonce: (previous?.nonce ?? 0) + 1 }));
    setAtPage(pageNo);
    setSelectedText(null);
    setHistoryOpen(false);
    setAskOpen(false);
  }

  function showCitations(next: Citation[]) {
    setCitations(next);
    setActiveCitation(0);
  }

  // A new answer: light its quotes, and turn the book to the first one.
  function handleAnswer(next: Citation[]) {
    showCitations(next);
    const first = next.find((c) => c.page_no !== null && c.start !== null);
    if (first?.page_no && first.page_no !== atPage) jumpTo(first.page_no);
  }

  function selectCitation(index: number) {
    const page = citations[index]?.page_no;
    setActiveCitation(index);
    if (page) jumpTo(page);
  }

  const history = <HistoryRail bookId={bookId} onJump={jumpTo} onReplay={showCitations} refreshKey={activity} />;
  const conversation = (
    <ConversationRail
      atPage={atPage}
      bookId={bookId}
      onActivity={() => setActivity((n) => n + 1)}
      onAnswer={handleAnswer}
      activeCitation={activeCitation}
      onSelectCitation={selectCitation}
      selectedText={selectedText}
    />
  );

  return (
    <div className="dark flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/shelf"
            className="shrink-0 cursor-pointer rounded-sm font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            ← Shelf
          </Link>
          <span aria-hidden className="h-4 w-px bg-border" />
          <h1 className="truncate font-serif text-[1.0625rem] tracking-[-0.01em]">{title ?? "\u00a0"}</h1>
          {atPage && (
            <span className="hidden shrink-0 font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase tabular-nums xs:inline">
              Page {atPage}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!wide && (
            <>
              <button type="button" className={RAIL_BUTTON} onClick={() => setHistoryOpen(true)}>
                History
              </button>
              <button type="button" className={cn(RAIL_BUTTON, "hidden xs:block")} onClick={() => setAskOpen(true)}>
                Ask
              </button>
            </>
          )}
          <AccountMenu />
        </div>
      </header>

      <div className={cn("grid min-h-0 flex-1", wide && "grid-cols-[17rem_minmax(0,1fr)_22rem]")}>
        {wide && <aside className="min-h-0 border-r border-border">{history}</aside>}

        <main className={cn("flex min-w-0 items-center justify-center p-4 lg:p-6", !wide && "pb-24")}>
          <PageCanvas
            bookId={bookId}
            citations={citations}
            activeCitation={activeCitation}
            jump={jump}
            onPageChange={setAtPage}
            onSelect={setSelectedText}
            title={title ?? undefined}
          />
        </main>

        {wide && <aside className="min-h-0 border-l border-border">{conversation}</aside>}
      </div>

      {!wide && (
        <>
          <Sheet side="left" title="What you asked" open={historyOpen} onOpenChange={setHistoryOpen}>
            {history}
          </Sheet>
          <Sheet side="right" title="Ask the book" open={askOpen} onOpenChange={setAskOpen}>
            {conversation}
          </Sheet>

          {/* The mic stays one tap away while you read. */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur">
            <button
              type="button"
              onClick={() => setAskOpen(true)}
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary text-[0.9rem] font-medium text-primary-foreground outline-none transition-colors hover:bg-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
              {selectedText ? "Ask about this passage" : "Ask the book"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
