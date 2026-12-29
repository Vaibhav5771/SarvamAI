"use client";

import { Keyboard, Mic, MicOff, PhoneOff } from "lucide-react";
import dynamic from "next/dynamic";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";

import { AnswerCard } from "@/components/answer/AnswerCard";
import { Said, TurnBack } from "@/components/answer/TurnBack";
import { Button } from "@/components/auth/fields";
import { indicProps } from "@/components/editorial/Editorial";
import { MoreLanguages } from "@/components/MoreLanguages";
import { type LanguageCode, MAIN } from "@/lib/languages";
import { cn } from "@/lib/utils";

import type { Glass, SphereState } from "./Sphere";
import type { CallView, Mode } from "./useCall";

const Sphere = dynamic(() => import("./Sphere"), { ssr: false });

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";
const ROUND =
  `inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-background/50 text-foreground transition-colors duration-[var(--duration-fast)] hover:bg-background/80 ${FOCUS}`;
const PILL = `cursor-pointer rounded-full border px-3 py-1 text-[0.8125rem] transition-colors duration-[var(--duration-fast)] ${FOCUS}`;
const pill = (on: boolean) => cn(PILL, on ? "border-transparent bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:border-input hover:text-foreground");

const WORDS: Record<SphereState, string> = {
  idle: "Tap to talk with Smriti",
  connecting: "Opening the line…",
  listening: "Listening",
  hearing: "Hearing you",
  thinking: "Looking in the book",
  speaking: "Speaking",
  muted: "Muted",
};

const MODES: { value: Mode; label: string }[] = [
  { value: "why", label: "Why it was written" },
  { value: "meant", label: "What it means" },
  { value: "argue", label: "Argue with me" },
];

export const stateOf = ({ call }: CallView): SphereState => (call.muted && call.phase === "listening" ? "muted" : call.phase);

/** The sphere is the button that starts the call, and while it speaks, the one that hushes it. */
export function SphereButton({ view, className, ...look }: { view: CallView; className: string; glass?: Glass; asleep?: boolean }) {
  const { engine, call } = view;
  const speaking = call.phase === "speaking";
  const free = call.phase === "idle" || speaking;
  return (
    <button
      type="button"
      // Not `disabled`: the keyboard would lose its place each time the state changes.
      aria-disabled={!free || undefined}
      aria-label={speaking ? "Stop speaking" : call.live ? "Smriti is on the line" : "Talk with Smriti"}
      onClick={() => (speaking ? engine.hush() : call.phase === "idle" && void engine.start())}
      className={cn("shrink-0 rounded-full", free ? "cursor-pointer" : "cursor-default", FOCUS)}
    >
      <Sphere state={stateOf(view)} engine={engine} className={className} {...look} />
    </button>
  );
}

export function Controls({ view }: { view: CallView }) {
  const { engine, call } = view;
  if (!call.live) return null;
  return (
    <div role="group" aria-label="The call" className="flex items-center gap-2">
      <button type="button" aria-pressed={call.muted} aria-label="Mute the microphone" title={call.muted ? "Unmute" : "Mute"} onClick={() => engine.mute(!call.muted)} className={cn(ROUND, call.muted && "bg-primary text-primary-foreground hover:bg-primary/90")}>
        {call.muted ? <MicOff aria-hidden className="size-4.5" /> : <Mic aria-hidden className="size-4.5" />}
      </button>
      <button type="button" aria-label="End the call" title="End the call" onClick={() => engine.end()} className={cn(ROUND, "border-transparent bg-destructive/85 text-background hover:bg-destructive")}>
        <PhoneOff aria-hidden className="size-4.5" />
      </button>
    </div>
  );
}

/** What is being said, by either side, so the page reads right with the sound off. */
export function Caption({ view, className }: { view: CallView; className?: string }) {
  const { call } = view;
  const words = call.heard ? [call.phase === "hearing" ? call.asked : "", call.heard].filter(Boolean).join(" ") : call.phase === "thinking" ? call.asked : "";
  const { lang, className: script } = indicProps(words);
  return (
    <p lang={lang} className={cn("text-foreground", script, className)}>
      {words}
    </p>
  );
}

export function Status({ view, className, thinking = WORDS.thinking }: { view: CallView; className?: string; /** what she does when asked something */ thinking?: string }) {
  const { call } = view;
  return (
    <p role="status" className={cn("flex items-center gap-2 text-[0.8125rem] font-medium", className)}>
      {/* The one red thing: the microphone is open right now (spec 0001). */}
      {call.live && !call.muted && call.phase !== "connecting" && <span aria-hidden className="size-2 rounded-full bg-recording" />}
      {call.phase === "thinking" ? thinking : WORDS[stateOf(view)]}
    </p>
  );
}

export function Languages({ value, onChoose, className }: { /** null while they have not chosen one */ value: LanguageCode | null; onChoose: (code: LanguageCode) => void; className?: string }) {
  const more = value !== null && !MAIN.some((l) => l.code === value);
  return (
    <div className={cn("flex flex-wrap justify-center gap-1.5", className)} role="group" aria-label="Language to talk in">
      {MAIN.map(({ code, label, name }) => (
        <button key={code} type="button" aria-pressed={value === code} aria-label={name} onClick={() => onChoose(code)} className={cn(pill(value === code), code !== "en-IN" && "font-indic leading-indic")}>
          {label}
        </button>
      ))}
      <MoreLanguages value={value} onChoose={onChoose} className={cn(pill(more), more && "leading-indic")} />
    </div>
  );
}

/** For a quiet room: the same conversation, typed. And how Smriti should take the question. */
function Typing({ view }: { view: CallView }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const busy = view.call.phase === "thinking";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    view.engine.type(text);
    setText("");
  };
  return (
    <div className="flex flex-col gap-4">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn("inline-flex min-h-8 cursor-pointer items-center justify-center gap-2 self-center rounded-full px-3 text-[0.8125rem] text-muted-foreground hover:text-foreground", FOCUS)}>
        <Keyboard aria-hidden className="size-4" />
        {open ? "Close the keyboard" : "Type instead, or choose how to ask"}
      </button>
      {open && (
        <>
          <form className="flex gap-2" onSubmit={submit}>
            <input
              aria-label="Type to Smriti"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What is this page saying?"
              className={cn("h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base text-foreground placeholder:text-muted-foreground sm:text-[0.9rem]", FOCUS)}
            />
            <Button type="submit" busy={busy} busyLabel="…" disabled={!text.trim()} className="w-auto shrink-0 px-4">
              Send
            </Button>
          </form>
          <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="How to take the question">
            {MODES.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={view.mode === value} onClick={() => view.setMode(value)} className={pill(view.mode === value)}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Left out where there is no open book to light them in. */
type Quotes = { activeCitation?: number; onSelectCitation?: (index: number) => void };

function Exchange({ view, activeCitation, onSelectCitation }: { view: CallView } & Quotes) {
  const { answer, verdict } = view;
  // What is new comes into sight by itself: hands-free means nobody scrolls.
  const self = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const speaking = view.call.phase === "speaking";
  useEffect(() => {
    if (!speaking || !self.current) return;
    // Not scrollIntoView: that would move the page behind as well.
    let box: HTMLElement | null = self.current;
    while (box && getComputedStyle(box).overflowY !== "auto") box = box.parentElement;
    box?.scrollTo({ top: verdict && back.current ? back.current.getBoundingClientRect().top - self.current.getBoundingClientRect().top : 0, behavior: "smooth" });
  }, [answer, verdict, speaking]);
  return (
    <div ref={self} className="flex flex-col gap-5">
      {answer && (
        <>
          <Said>{answer.question}</Said>
          <AnswerCard
            answer={answer.answer}
            citations={answer.citations}
            grounding={answer.grounding}
            reading={answer.reading}
            activeCitation={activeCitation}
            onSelectCitation={onSelectCitation}
          />
          {answer.turn_back && (
            <div ref={back}>
              <TurnBack question={answer.turn_back} verdict={verdict} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Beside the book, on a wide screen. */
export function CallPanel({ view, ...quotes }: { view: CallView } & Quotes) {
  return (
    <section aria-label="Smriti" className="flex h-full flex-col">
      <div className="flex shrink-0 flex-col items-center gap-3 px-6 pb-4">
        <SphereButton view={view} className="-mt-3 -mb-[2.5dvh] size-[min(18rem,32dvh)]" />
        <Status view={view} />
        <Caption view={view} className="line-clamp-2 min-h-7 text-center text-[1.0625rem] leading-relaxed" />
        <div className="flex min-h-11 flex-wrap items-center justify-center gap-3">
          <Languages value={view.lang} onChoose={view.setLang} />
          <Controls view={view} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        <Exchange view={view} {...quotes} />
      </div>
      <div className="shrink-0 border-t border-border px-6 py-3">
        <Typing view={view} />
      </div>
    </section>
  );
}

/** On the audiobook tablet: Smriti and what `children` say about the book on one side, the words on the other.
    It fills its container, and needs it to be a size container. */
export function CallSpread({ view, children, ...quotes }: { view: CallView; children: ReactNode } & Quotes) {
  return (
    <section aria-label="Smriti" className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] @3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @3xl:grid-rows-1">
      <div className="flex min-h-0 flex-col items-center justify-center gap-2 px-4 pb-3 @3xl:gap-3 @3xl:pb-5">
        <SphereButton view={view} className="-mt-3 -mb-2 size-28 @3xl:-mt-6 @3xl:size-[min(17rem,30dvh)]" />
        <Status view={view} />
        <Caption view={view} className="line-clamp-2 text-center text-base leading-relaxed empty:hidden" />
        <Controls view={view} />
        {children}
      </div>
      <div className="flex min-h-0 flex-col border-border @max-3xl:border-t @3xl:border-l">
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {view.answer ? (
            <Exchange view={view} {...quotes} />
          ) : (
            <p className="mx-auto mt-[12%] max-w-72 text-center text-lg leading-relaxed text-balance text-muted-foreground">Ask about what you just heard, or anything else in this book.</p>
          )}
        </div>
        <div className="shrink-0 border-t border-border px-6 py-2.5">
          <Typing view={view} />
        </div>
      </div>
    </section>
  );
}

/** Under the book, on a narrow one: the call stays in reach while reading, and the words open over the page. */
export function CallBar({ view, onOpen }: { view: CallView; onOpen: () => void }) {
  const { call, answer, verdict } = view;
  const last = verdict?.verdict_text ?? answer?.answer ?? "";
  const { lang, className } = indicProps(last);
  return (
    <section aria-label="Smriti" className="absolute inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-border bg-background/85 px-3 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      <SphereButton view={view} className="-my-2 size-24" />
      <button type="button" onClick={onOpen} className={cn("min-h-16 min-w-0 flex-1 cursor-pointer rounded-sm py-2 text-left", FOCUS)}>
        <Status view={view} />
        {call.heard || call.phase === "thinking" ? (
          <Caption view={view} className="line-clamp-2 text-[0.875rem]" />
        ) : (
          <span lang={last ? lang : undefined} className={cn("line-clamp-2 text-[0.8125rem] text-muted-foreground", className)}>
            {last || "Language, typing and answers"}
          </span>
        )}
      </button>
      <Controls view={view} />
    </section>
  );
}

/** What CallBar opens. No sphere here: there is only ever one. */
export function CallWords({ view, ...quotes }: { view: CallView } & Quotes) {
  return (
    <div className="flex flex-col gap-5 px-5 py-6">
      <Languages value={view.lang} onChoose={view.setLang} />
      <Typing view={view} />
      <Exchange view={view} {...quotes} />
    </div>
  );
}
