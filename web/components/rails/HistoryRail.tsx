"use client";

import { useCallback, useEffect, useState } from "react";

import type { Citation } from "@/components/answer/AnswerCard";
import { Button, TextLink } from "@/components/auth/fields";
import { UnderstoodChip, indicProps } from "@/components/editorial/Editorial";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Turn {
  turn_id: number;
  question: string;
  answer: string;
  pages: number[];
  score: number | null;
  citations?: Citation[];
}

interface Memory {
  id: number;
  fact: string;
  page: number | null;
}

interface HistoryRailProps {
  bookId: string;
  /** Changes whenever there is something new to fetch. */
  refreshKey: number;
  onJump: (pageNo: number) => void;
  /** Re lights the quotes a past answer rested on. Stored offsets, never re matched. */
  onReplay?: (citations: Citation[]) => void;
}

const FILTERS = [
  { value: "", label: "All" },
  { value: "from_book", label: "Answered" },
  { value: "replied", label: "Replied" },
  { value: "not_found", label: "Not in book" },
];

const EYEBROW = "font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase";
const FIELD =
  "h-9 w-full rounded-lg border border-input bg-card px-3 text-[0.8125rem] text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function HistoryRail({ bookId, refreshKey, onJump, onReplay }: HistoryRailProps) {
  const { apiFetch } = useApi();
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [editing, setEditing] = useState<{ id: number; fact: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0); // bumped after an edit

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const query = new URLSearchParams({ type: filter, q: search });
        // One at a time: concurrent calls to the API have been seen failing
        // at the connection level in the browser.
        const history = await apiFetch(`/books/${bookId}/history?${query}`);
        const memory = await apiFetch(`/books/${bookId}/memory`);
        if (!history.ok || !memory.ok) throw new Error("request failed");
        const [turnData, memoryData] = [await history.json(), await memory.json()];
        if (cancelled) return;
        setTurns(turnData as Turn[]);
        setMemories(memoryData as Memory[]);
        setError(null);
      } catch {
        if (!cancelled) setError("Your history didn't load.");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, bookId, filter, search, refreshKey, version]);

  const change = useCallback(
    async (id: number, init: RequestInit) => {
      try {
        const res = await apiFetch(`/books/${bookId}/memory/${id}`, init);
        if (!res.ok) throw new Error();
        setEditing(null);
        setVersion((v) => v + 1);
      } catch {
        setError("That change didn't save.");
      }
    },
    [apiFetch, bookId],
  );

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-4 py-6">
      <div className="flex flex-col gap-2.5">
        <p className={EYEBROW}>What you asked</p>
        <input
          aria-label="Search your questions"
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search…"
          value={search}
          className={FIELD}
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter questions">
          {FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn(
                "cursor-pointer rounded-full border px-2.5 py-0.5 text-[0.75rem] outline-none transition-colors duration-[var(--duration-fast)]",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                filter === value
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-input hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-[0.8125rem] text-destructive">{error}</p>}

      <ul className="flex flex-col divide-y divide-border border-y border-border">
        {turns.length === 0 && (
          <li className="py-4 font-serif text-[0.9375rem] leading-relaxed text-muted-foreground">
            Nothing asked yet. Hold the mic and ask this page anything.
          </li>
        )}
        {turns.map((turn) => {
          const ind = indicProps(turn.question);
          const page = turn.citations?.find((c) => c.page_no !== null)?.page_no ?? turn.pages[0];
          return (
            <li key={turn.turn_id}>
              <button
                className="group w-full cursor-pointer rounded-sm py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default"
                disabled={!page}
                onClick={() => {
                  if (!page) return;
                  onReplay?.(turn.citations ?? []);
                  onJump(page);
                }}
                title={turn.answer}
                type="button"
              >
                <span
                  lang={ind.lang}
                  className={cn(
                    "line-clamp-2 font-serif text-[0.9375rem] leading-snug text-foreground",
                    !page && "text-muted-foreground",
                    ind.className,
                  )}
                >
                  {turn.question}
                </span>
                <span className="mt-1 block font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase tabular-nums group-enabled:group-hover:text-foreground">
                  {page ? `Page ${page}` : "Not in this book"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-2.5">
        <p className={EYEBROW}>What you understood</p>
        {memories.length === 0 && (
          <p className="font-serif text-[0.9375rem] leading-relaxed text-muted-foreground">
            Answer the book back, and what you understood is kept here.
          </p>
        )}
        <ul className="flex flex-col gap-3">
          {memories.map((memory, i) => {
            const ind = indicProps(memory.fact);
            // A row with no id (an older API build) must never match a null
            // `editing`: undefined === undefined would open every row at once.
            const isEditing = editing !== null && memory.id !== undefined && editing.id === memory.id;
            return (
              <li className="flex flex-col gap-2 border-l-2 border-grounded/40 pl-3" key={memory.id ?? `row-${i}`}>
                {isEditing && editing ? (
                  <form
                    className="flex flex-col gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void change(memory.id, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ fact: editing.fact }),
                      });
                    }}
                  >
                    <textarea
                      aria-label="Correct this in your own words"
                      className={cn(FIELD, "min-h-20 resize-y py-2 font-serif leading-relaxed")}
                      maxLength={500}
                      onChange={(e) => setEditing({ id: memory.id, fact: e.target.value })}
                      value={editing.fact}
                    />
                    <div className="flex gap-2">
                      <Button className="h-8 text-[0.8125rem]" disabled={!editing.fact.trim()} type="submit">
                        Save
                      </Button>
                      <Button
                        className="h-8 text-[0.8125rem]"
                        onClick={() => setEditing(null)}
                        type="button"
                        variant="quiet"
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <p lang={ind.lang} className={cn("font-serif text-[0.9375rem] leading-relaxed", ind.className)}>
                      {memory.fact}
                    </p>
                    <div className="flex items-center gap-3 text-[0.75rem]">
                      <UnderstoodChip />
                      {memory.page && (
                        <button
                          type="button"
                          onClick={() => onJump(memory.page!)}
                          className="cursor-pointer font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase tabular-nums hover:text-foreground"
                        >
                          Page {memory.page}
                        </button>
                      )}
                      <span className="ml-auto flex gap-3">
                        <TextLink
                          className="text-[0.75rem]"
                          onClick={() => setEditing({ id: memory.id, fact: memory.fact })}
                        >
                          Correct
                        </TextLink>
                        <TextLink className="text-[0.75rem]" onClick={() => void change(memory.id, { method: "DELETE" })}>
                          Forget
                        </TextLink>
                      </span>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
