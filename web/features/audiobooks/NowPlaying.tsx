"use client";

import { ChevronLeft, ChevronRight, LoaderCircle, MessageCircleQuestion, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward, Volume2 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { CallSpread } from "@/features/assistant/CallPanel";
import type { Note, Turn } from "@/features/assistant/engine";
import { useCall } from "@/features/assistant/useCall";
import type { LanguageCode } from "@/lib/languages";
import { cn } from "@/lib/utils";

import { NOTES } from "../library3d/SceneManager/notes";
import { Disc, Levels } from "./Disc";
import { useCountdown } from "./hooks";
import type { Audiobook } from "./catalogue";
import type { Listening, Narrator, Trouble } from "./narrator";
import { Range } from "./Range";
import { placeOf } from "./recordings";
import { Segments } from "./Segments";
import { MAIN, ROUND, TEXT } from "./styles";
import { clock } from "./timeline";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const SKIP = 15; // seconds
const NEXT_IN = 6; // seconds until a page that is ready goes on by itself
const BACK_IN = 8; // and until the book does, after an answer

const TROUBLES: Record<Trouble, { say: string; again: boolean }> = {
  allowance: { say: "Today’s new narration is used up. Pages that were read out before still play.", again: false },
  credit: { say: "The Sarvam credits are used up, so nothing new can be read out.", again: false },
  off: { say: "Sarvam’s voice is switched off on this server.", again: false },
  lost: { say: "The narrator couldn’t be reached.", again: true },
};

function Prompt({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return (
    <div role="status" className="flex animate-in flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl bg-foreground/8 py-2.5 pr-2.5 pl-4 text-sm duration-300 fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none">
      <span className="min-w-0 flex-1 basis-40 leading-snug">{children}</span>
      <span className="flex items-center gap-1">{actions}</span>
    </div>
  );
}

/** Who reads: LibriVox's volunteers the whole book, or Sarvam a page at a time. */
export type Voice = "people" | "sarvam";

type Props = {
  book: Audiobook;
  narrator: Narrator;
  view: Listening;
  lang: LanguageCode;
  voice: Voice;
  onVoice: (voice: Voice) => void;
  /** a page, or a part of the recording; null is where they left it */
  onOpen: (to: number | null) => void;
  rate: number;
  volume: number;
  onRate: (rate: number) => void;
  onVolume: (volume: number) => void;
  /** a question in between: the book is paused, and Smriti is there */
  asking: boolean;
  onAsking: (asking: boolean) => void;
  /** the question is over, and the book goes on */
  onResume: () => void;
  /** to the audiobook before or after this one; null when there is only this one */
  onBook: ((way: 1 | -1) => void) | null;
};

/** The player. It reads one page and asks before the next, and Smriti can be asked about the book in between. */
export function NowPlaying({ book, narrator, view, lang, voice, onVoice, onOpen, rate, volume, onRate, onVolume, asking, onAsking, onResume, onBook }: Props) {
  const { status, page, at, total } = view;
  const [scrub, setScrub] = useState<number | null>(null);
  const [leaf, setLeaf] = useState<number | null>(null);
  const [stopped, setStopped] = useState<number | null>(null); // the page after which they chose not to go on
  const go = (to: number) => onOpen(to);
  const people = voice === "people";
  const parts = page ? page.part !== undefined : people; // another language, chosen while asking, only counts afterwards
  const [unit, Unit] = parts ? ["part", "Part"] : ["page", "Page"];

  // ---- a question in between
  const [notice, setNotice] = useState<Note | null>(null);
  const [answered, setAnswered] = useState(false); // the last thing said was an answer, and nobody chose to talk on
  const call = useCall({
    bookId: String(book.id),
    atPage: parts ? null : (page?.page_no ?? null), // a part says nothing about our pages
    listening: true,
    onNote: setNotice,
    onTurn: (turn: Turn) => {
      setNotice(null);
      setAnswered(turn.kind === "question" || turn.kind === "reply");
      if (turn.kind === "goodbye") leaving.current = true;
    },
  });
  const leaving = useRef(false);
  const { engine } = call;

  const ask = () => {
    narrator.pause();
    leaving.current = false;
    setNotice(null);
    setAnswered(false);
    onAsking(true);
    void engine.start();
  };
  const back = () => {
    engine.end();
    onAsking(false);
    setAnswered(false);
    onResume();
  };
  const backNow = useRef(back);
  useEffect(() => {
    backNow.current = back;
  });
  const { phase, live } = call.call;
  // They said goodbye to Smriti, not to the book.
  useEffect(() => {
    if (asking && !live && phase === "idle" && leaving.current) backNow.current();
  }, [asking, live, phase]);
  const backIn = useCountdown(asking && answered && (phase === "listening" || phase === "idle"), BACK_IN, back);

  // ---- the next page
  const over = status === "ended" && !asking && page !== null;
  const next = page?.next ?? null;
  const nextIn = useCountdown(over && next !== null && page.next_saved && stopped !== page.page_no, NEXT_IN, () => next && go(next));

  const toggle = () => (status === "idle" ? onOpen(null) : status === "playing" || status === "loading" ? narrator.pause() : narrator.play());
  const keys = useRef({ toggle, asking });
  useEffect(() => {
    keys.current = { toggle, asking };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && keys.current.asking && !(e.target instanceof Element && e.target.closest("[role=menu]"))) {
        e.preventDefault(); // back to the book, not out of the chair
        return backNow.current();
      }
      if (e.key !== " " || keys.current.asking || (e.target instanceof Element && e.target.closest("button, input, a, [role=menu]"))) return;
      e.preventDefault();
      keys.current.toggle();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, []);

  const ready = page !== null && status !== "trouble";
  const now = scrub ?? at;
  const letGo = () => {
    if (scrub === null) return;
    narrator.seek(scrub);
    setScrub(null);
  };
  const [left] = useState(() => placeOf(book.id).part);
  const here = page?.page_no ?? (people ? left : (book.page ?? book.begins));
  const count = people ? page?.n_pages : book.pages;
  const trouble = status === "trouble" && view.trouble ? TROUBLES[view.trouble] : null;

  if (asking)
    return (
      <CallSpread view={call}>
        <div className="flex flex-wrap items-center justify-center gap-1 @3xl:mt-3">
          <button type="button" onClick={back} className={MAIN}>
            <Play aria-hidden className="size-4 fill-current" />
            {backIn === null ? "Back to the book" : `Back to the book in ${backIn}`}
          </button>
          {backIn !== null && (
            <button type="button" onClick={() => setAnswered(false)} className={TEXT}>
              Keep talking
            </button>
          )}
        </div>
        <p role={notice ? "alert" : undefined} className="text-center text-xs text-muted-foreground">
          {notice ? [NOTES[notice].label, NOTES[notice].detail].filter(Boolean).join(", ") : `${book.title} is paused at ${clock(at)} on ${unit} ${here}`}
        </p>
      </CallSpread>
    );

  return (
    <div className="grid min-h-0 flex-1 animate-in place-items-center px-4 pb-4 duration-500 [container-type:size] fade-in-0 motion-reduce:animate-none">
      {/* After Kokonut UI's Now Playing: a card with a disc that can be spun to scrub. */}
      <div style={{ "--accent-ink": `color-mix(in oklab, ${book.cloth} 62%, white)` } as React.CSSProperties} className="flex max-h-full w-full max-w-[42rem] flex-col gap-[min(1.25rem,2.6cqh)] overflow-y-auto tablet-glass rounded-[2rem] p-[min(1.75rem,4cqh)] [scrollbar-width:none]">
        <div className="flex items-center gap-[calc(1.25rem+4cqw)]">
          <Disc book={book} playing={status === "playing" && scrub === null} onSpin={ready ? (by) => setScrub(Math.min(total, Math.max(0, at + by))) : null} onLetGo={letGo} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[0.6875rem] font-medium tracking-wider text-muted-foreground uppercase">
              <Levels playing={status === "playing"} />
              <span role="status">{status === "loading" ? (people ? "Fetching the recording" : "One moment") : status === "playing" ? "Now playing" : status === "idle" ? "Ready to play" : "Paused"}</span>
            </p>
            <h2 title={book.title} className="mt-[min(0.75rem,1.6cqh)] line-clamp-2 text-[clamp(1.25rem,5.6cqh,2.25rem)] leading-[1.08] font-semibold tracking-[-0.03em]">
              {book.title}
            </h2>
            <p className="mt-1 truncate text-sm text-muted-foreground">{book.author}</p>
            <p className="mt-[min(0.75rem,1.6cqh)] font-mono text-[0.6875rem] text-muted-foreground tabular-nums">
              <span className="@max-xl:hidden">{book.genre} · </span>
              {unit} {here}
              {count && ` of ${count}`}
            </p>
            {people && <p title={page?.part} className="mt-1 truncate text-xs text-muted-foreground">{page?.part ? `${page.part} · ` : ""}LibriVox volunteers</p>}
            {book.recorded && lang === "en-IN" && (
              <Segments
                label="Read by"
                options={[
                  { value: "people" as Voice, label: "Full recording", name: "The whole book, read by LibriVox volunteers" },
                  { value: "sarvam" as Voice, label: "Sarvam", name: "Sarvam AI, a page at a time" },
                ]}
                value={voice}
                onChange={onVoice}
                className="mt-[min(0.75rem,1.6cqh)]"
                button="h-7 px-2.5 text-xs"
              />
            )}
          </div>
        </div>

        <div>
          <Range
            aria-label={`Place on this ${unit}`}
            aria-valuetext={`${clock(now)} of ${clock(total)}`}
            value={now}
            max={Math.max(total, 1)}
            step={0.1}
            disabled={!ready}
            onChange={(e) => setScrub(Number(e.target.value))}
            onPointerUp={letGo}
            onKeyUp={letGo}
          />
          <div className="mt-0.5 flex justify-between text-xs font-medium text-muted-foreground tabular-nums">
            <span>{clock(now)}</span>
            <span>{total ? clock(total) : "–:––"}</span>
          </div>
        </div>

        <div role="group" aria-label="Player" className="flex items-center justify-center gap-2 @xl:gap-3">
          <button type="button" disabled={!onBook} aria-label="Previous audiobook" title="Previous audiobook" onClick={() => onBook?.(-1)} className={ROUND}>
            <SkipBack aria-hidden className="size-5 fill-current" />
          </button>
          <button type="button" disabled={!ready} aria-label={`Back ${SKIP} seconds`} title={`Back ${SKIP} seconds`} onClick={() => narrator.skip(-SKIP)} className={ROUND}>
            <RotateCcw aria-hidden className="size-5" />
          </button>
          <button
            type="button"
            aria-label={status === "playing" || status === "loading" ? "Pause" : "Play"}
            onClick={toggle}
            className="inline-flex size-14 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors duration-[var(--duration-fast)] outline-none hover:bg-primary/88 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {status === "loading" ? <LoaderCircle aria-hidden className="size-5.5 animate-spin" /> : status === "playing" ? <Pause aria-hidden className="size-5.5 fill-current" /> : <Play aria-hidden className="size-5.5 translate-x-px fill-current" />}
          </button>
          <button type="button" disabled={!ready} aria-label={`Forward ${SKIP} seconds`} title={`Forward ${SKIP} seconds`} onClick={() => narrator.skip(SKIP)} className={ROUND}>
            <RotateCw aria-hidden className="size-5" />
          </button>
          <button type="button" disabled={!onBook} aria-label="Next audiobook" title="Next audiobook" onClick={() => onBook?.(1)} className={ROUND}>
            <SkipForward aria-hidden className="size-5 fill-current" />
          </button>
        </div>

        {trouble ? (
          <Prompt
            actions={
              trouble.again && (
                <button type="button" onClick={() => narrator.retry()} className={MAIN}>
                  Try again
                </button>
              )
            }
          >
            {trouble.say}
          </Prompt>
        ) : over && next === null ? (
          <Prompt actions={null}>That was the last {unit} of {book.title}.</Prompt>
        ) : over && stopped !== page.page_no ? (
          <Prompt
            actions={
              <>
                <button type="button" onClick={() => setStopped(page.page_no)} className={TEXT}>
                  Stop here
                </button>
                <button type="button" onClick={() => next && go(next)} className={MAIN}>
                  Continue
                </button>
              </>
            }
          >
            {Unit} {page.page_no} is finished. {nextIn === null ? `Go on to ${unit} ${next}?` : `${Unit} ${next} starts in ${nextIn}.`}
          </Prompt>
        ) : (
          <div className="flex items-center gap-2">
            <button type="button" disabled={!page?.prev} aria-label={`Previous ${unit}`} title={`Previous ${unit}`} onClick={() => page?.prev && go(page.prev)} className={ROUND}>
              <ChevronLeft aria-hidden className="size-4.5" />
            </button>
            <span aria-hidden className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {Unit} {leaf ?? here}
            </span>
            <Range
              aria-label={people ? "Part of the recording" : "Page of the book"}
              value={leaf ?? here}
              min={people ? 1 : book.begins}
              max={count ?? here}
              onChange={(e) => setLeaf(Number(e.target.value))}
              onPointerUp={() => leaf !== null && (go(leaf), setLeaf(null))}
              onKeyUp={(e) => e.key === "Enter" && leaf !== null && (go(leaf), setLeaf(null))}
              onBlur={() => setLeaf(null)}
            />
            <span aria-hidden className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {count ?? "–"}
            </span>
            <button type="button" disabled={!next} aria-label={`Next ${unit}`} title={`Next ${unit}`} onClick={() => next && go(next)} className={ROUND}>
              <ChevronRight aria-hidden className="size-4.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Segments label="Speed" options={SPEEDS.map((s) => ({ value: s, label: `${s}×`, name: `${s} times the speed` }))} value={rate} onChange={onRate} button="min-w-9 px-1.5 text-xs tabular-nums" />
          <label className="flex min-w-24 flex-1 items-center gap-2 @3xl:max-w-36">
            <Volume2 aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="sr-only">Volume</span>
            <Range value={volume} max={1} step={0.05} onChange={(e) => onVolume(Number(e.target.value))} />
          </label>
          <button type="button" disabled={!page} onClick={ask} className={cn(TEXT, "bg-foreground/8")}>
            <MessageCircleQuestion aria-hidden className="size-4.5" />
            Ask Smriti
          </button>
        </div>
      </div>
    </div>
  );
}
