"use client";

import { ArrowLeft, ChevronLeft, ChevronRight, Headphones, Heart, History } from "lucide-react";
import { useState } from "react";

import type { Citation } from "@/components/answer/AnswerCard";
import { StatusIsland, type IslandTask } from "@/components/kokonutui/status-island";
import { HistoryRail } from "@/components/rails/HistoryRail";
import { Sheet } from "@/components/ui/Sheet";
import { CallBar, CallPanel, CallWords } from "@/features/assistant/CallPanel";
import type { Turn } from "@/features/assistant/engine";
import { useCall } from "@/features/assistant/useCall";
import { cn } from "@/lib/utils";

import type { Marks } from "./BookActions";
import { NOTES } from "./notes";
import { usePanelFits } from "./panel";

const TOOL =
  "inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground/85 outline-none transition-colors duration-[var(--duration-fast)] " +
  "hover:bg-background/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent";

type Props = {
  bookId: number;
  /** the stored page at the top of what is open */
  atPage: number | null;
  /** quotes to light in the book; it turns to the active one when `turn` is set */
  onQuotes: (citations: Citation[], active: number, turn: boolean) => void;
  onJump: (page: number) => void;
  marks: Marks | null;
  failed: string | null;
  back: boolean;
  on: boolean;
  onStep: (way: 1 | -1) => void;
  onMark: (marks: Marks) => void;
  onClose: () => void;
  /** only for a book that can be heard: takes it to the tablets, at this page */
  onHear?: () => void;
};

/** Smriti, beside the book in the reader's hands. On a narrow screen she waits in a bar under it.
    The call belongs to this component: it ends when the book goes back, and there is never a second microphone. */
export function ReadingPanel({ bookId, atPage, onQuotes, onJump, marks, failed, back, on, onStep, onMark, onClose, onHear }: Props) {
  const fits = usePanelFits();
  const [shown, setShown] = useState<{ citations: Citation[]; active: number }>({ citations: [], active: 0 });
  const [activity, setActivity] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [wordsOpen, setWordsOpen] = useState(false);
  const [tasks, setTasks] = useState<IslandTask[]>([]);

  const note = (task: IslandTask) => setTasks((all) => [...all.filter((t) => t.id !== task.id), task]);
  const show = (citations: Citation[], active: number, turn: boolean) => {
    setShown({ citations, active });
    onQuotes(citations, active, turn);
  };

  const view = useCall({
    bookId: String(bookId),
    atPage,
    onNote: (n) => note({ id: NOTES[n].status, ...NOTES[n] }),
    onTurn: (turn: Turn) => {
      setTasks((all) => all.filter((t) => t.status !== "error"));
      if (turn.kind !== "question" && turn.kind !== "reply") return;
      setActivity((n) => n + 1);
      if (turn.kind === "question") {
        const first = turn.citations.findIndex((c) => c.page_no !== null && c.start !== null);
        show(turn.citations, Math.max(0, first), first >= 0);
      } else if (turn.memory_delta) note({ id: "memory", label: "Saved to what you understand", detail: turn.memory_delta.fact, status: "done" });
    },
  });

  const quotes = {
    activeCitation: shown.active,
    onSelectCitation: (active: number) => {
      show(shown.citations, active, true);
      setWordsOpen(false);
    },
  };

  const tools = (
    <div role="group" aria-label="This book" className="flex items-center">
      <button type="button" onClick={onClose} title="Back to Bookshelf" className={cn(TOOL, "w-auto gap-2 px-3 text-sm whitespace-nowrap")}>
        <ArrowLeft aria-hidden className="size-4.5" />
        <span className="sr-only">Back to </span>Bookshelf
      </button>
      <button type="button" disabled={!back} onClick={() => onStep(-1)} aria-label="Turn a page back" title="Turn a page back" className={TOOL}>
        <ChevronLeft aria-hidden className="size-4.5" />
      </button>
      <button type="button" disabled={!on} onClick={() => onStep(1)} aria-label="Turn the page" title="Turn the page" className={TOOL}>
        <ChevronRight aria-hidden className="size-4.5" />
      </button>
      <button type="button" disabled={!marks} aria-pressed={!!marks?.favourite} aria-label="Mark as Favourite" title={marks?.favourite ? "A favourite" : "Mark as Favourite"} onClick={() => marks && onMark({ ...marks, favourite: !marks.favourite })} className={TOOL}>
        <Heart aria-hidden className={cn("size-4.5", marks?.favourite && "fill-current")} />
      </button>
      <button type="button" onClick={() => setHistoryOpen(true)} aria-label="What you asked" title="What you asked" className={TOOL}>
        <History aria-hidden className="size-4.5" />
      </button>
    </div>
  );
  // Smriti answers here; to be read to, they go to the tablets.
  const hear = onHear && (
    <button
      type="button"
      onClick={onHear}
      className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2.5 rounded-full border border-border bg-background/60 px-5 text-sm backdrop-blur-sm transition-colors duration-[var(--duration-fast)] outline-none hover:border-input hover:bg-background/85 focus-visible:ring-2 focus-visible:ring-ring lg:w-full"
    >
      <Headphones aria-hidden className="size-4 shrink-0" />
      Listen as audiobook instead
    </button>
  );
  const trouble = failed && (
    <p role="alert" className="rounded-xl bg-background/70 px-3 py-2 text-center text-xs">
      {failed}
    </p>
  );

  return (
    <>
      {fits ? (
        <aside className="pointer-events-auto absolute inset-y-0 right-0 flex w-96 animate-in flex-col border-l border-border bg-background/60 backdrop-blur-xl duration-700 select-text fade-in-0 slide-in-from-right-16 motion-reduce:animate-none">
          {/* The account button of the hall stands at the right end of this row. */}
          <div className="flex h-16 shrink-0 items-center pr-18 pl-3">{tools}</div>
          {trouble}
          {hear && <div className="grid shrink-0 px-4 pb-2">{hear}</div>}
          <div className="min-h-0 flex-1">
            <CallPanel view={view} {...quotes} />
          </div>
        </aside>
      ) : (
        <div className="pointer-events-auto mb-24 flex flex-col items-center gap-2 select-text">
          {trouble}
          {hear}
          <div className="rounded-full bg-background/60 px-1 backdrop-blur-sm">{tools}</div>
          <CallBar view={view} onOpen={() => setWordsOpen(true)} />
          <Sheet side="bottom" title="Smriti" open={wordsOpen} onOpenChange={setWordsOpen}>
            <CallWords view={view} {...quotes} />
          </Sheet>
        </div>
      )}

      <Sheet side="left" title="What you asked" open={historyOpen} onOpenChange={setHistoryOpen}>
        <HistoryRail
          bookId={String(bookId)}
          refreshKey={activity}
          onReplay={(citations) => show(citations, 0, false)}
          onJump={(page) => {
            onJump(page);
            setHistoryOpen(false);
          }}
        />
      </Sheet>

      <div className={cn("pointer-events-none absolute inset-x-4 top-19 z-20 *:pointer-events-auto *:mx-auto *:w-fit *:max-w-full", fits && "right-[25rem]")}>
        <StatusIsland tasks={tasks} onDismiss={(id) => setTasks((all) => all.filter((t) => t.id !== id))} />
      </div>
    </>
  );
}
