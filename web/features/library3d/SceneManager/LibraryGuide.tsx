"use client";

import { Keyboard, Languages as LanguagesIcon, Mic, Volume2, VolumeX, X } from "lucide-react";
import { type FormEvent, type RefObject, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/auth/fields";
import { indicProps } from "@/components/editorial/Editorial";
import { PILL } from "@/components/editorial/pill";
import { Caption, Controls, Languages, SphereButton, Status } from "@/features/assistant/CallPanel";
import type { Turn } from "@/features/assistant/engine";
import { useCall } from "@/features/assistant/useCall";
import { useApi } from "@/lib/api";
import type { LanguageCode } from "@/lib/languages";
import { cn } from "@/lib/utils";

import { type PlaceId, sight } from "../scenes/InteriorScene/guide";
import type { Solar } from "../scenes/SolarScene/solar";
import { usePanelFits } from "./panel";
import { NOTES } from "./notes";

const GLASS = { picture: "/library/interior/around.webp", turn: () => sight.yaw };
const ROUND =
  "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground/85 outline-none transition-colors duration-[var(--duration-fast)] hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-foreground/15";
const KEPT_QUIET = "smriti:quiet";
const GLIDE = 800; // milliseconds into the reading panel
const NOTE = 6000;
/** What she asks a reader whose language isn't known, in place of any introduction, and always in English (the user's
    wish). The API has the words she says, and these are for one that is older. */
const ASKING: PlaceId = "language";
const ASK = "Which language do you prefer?";

/** What GET /hall/places gives for each place: the whole introduction, and a line for when they come back. */
type Lines = Record<PlaceId, { line: string; short: string; audio_url: string | null; language_code: string }>;

/** She lags a little behind the reader's head and feet, and settles again. */
function useDrift(at: RefObject<HTMLDivElement | null>, asleep: boolean) {
  useEffect(() => {
    if (asleep || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let [then, x, y] = [performance.now(), 0, 0];
    let last = { ...sight };
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      const back = Math.exp(-3.2 * dt);
      x = Math.max(-54, Math.min(54, (x + (sight.yaw - last.yaw) * 210) * back));
      y = Math.max(-26, Math.min(26, (y + Math.hypot(sight.x - last.x, sight.z - last.z) * 26) * back));
      last = { ...sight };
      if (at.current) at.current.style.translate = `${x.toFixed(2)}px ${(y + 4 * Math.sin(now / 1100)).toFixed(2)}px`;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [at, asleep]);
}

/** Has the page been tapped or typed on? Until then a browser plays no sound. `inside` is told of a first tap on her
    own controls, which is a wish to talk rather than to be told something. */
function useTapped(own: RefObject<HTMLElement | null>, inside: () => void) {
  const [tapped, setTapped] = useState(() => navigator.userActivation?.hasBeenActive ?? false);
  useEffect(() => {
    if (tapped) return;
    const on = (e: Event) => {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // Shift alone doesn't count
      if (own.current?.contains(e.target as Node)) inside();
      setTapped(true);
    };
    const kinds = ["pointerup", "keydown"] as const;
    kinds.forEach((k) => addEventListener(k, on, true));
    return () => kinds.forEach((k) => removeEventListener(k, on, true));
  }, [tapped, own, inside]);
  return tapped;
}

type Props = {
  /** the globe itself, so the hall knows where she comes to and leaves from */
  globe: RefObject<HTMLDivElement | null>;
  /** she has come from her stand */
  here: boolean;
  /** they sent her back to it, and want to be left alone until they call */
  onStand: boolean;
  onCall: () => void;
  onDismiss: () => void;
  place: PlaceId | null;
  spot: string;
  /** she is in the reading panel or on the tablet instead */
  away: boolean;
  onGo: (spot: string) => void;
  /** something asked of the solar system: a WISH of solar.ts */
  onWish: (what: string) => void;
  /** what they look at there, so that she notices it, too */
  solar: Solar;
};

/** Smriti beside the reader, wherever in the hall they go. She introduces each place aloud once in a visit, and
    answers about the whole library. The call is hers: it ends when she goes over to a book or the tablet, so there is
    never a second microphone. */
export default function LibraryGuide({ globe, here, onStand, onCall, onDismiss, place, spot, away, onGo, onWish, solar }: Props) {
  const { apiFetch } = useApi();
  const self = useRef<HTMLElement>(null);
  const drift = useRef<HTMLDivElement>(null);
  const shown = here && !away;
  const fits = usePanelFits(); // if not, the solar system's controls take the foot of the page

  const [lines, setLines] = useState<{ lang: string; at: Lines } | "failed" | null>(null);
  const [first, setFirst] = useState<PlaceId | null>(null); // the place being introduced
  const [said, setSaid] = useState<{ line: string; general: boolean } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState<"type" | "language" | null>(null);
  const [text, setText] = useState("");
  const [quiet, setQuiet] = useState(() => localStorage.getItem(KEPT_QUIET) === "1");
  const [asleep, setAsleep] = useState(false);
  useDrift(drift, asleep);

  const introduced = useRef(new Set<PlaceId>());
  const { look, body } = useSyncExternalStore(solar.subscribe, solar.facts, solar.facts);
  const view = useCall({
    bookId: null,
    spot,
    seeing: place === "solar" && look === "near" ? body : undefined,
    onNote: (n) => setNote([NOTES[n].label, NOTES[n].detail].filter(Boolean).join(": ")),
    onTurn: (turn: Turn) => {
      setNote(null);
      if (!("line" in turn)) return;
      setSaid({ line: turn.line, general: turn.kind === "guide" && turn.general });
      if (turn.kind === "guide" && turn.go) onGo(turn.go);
      if (turn.kind === "guide" && turn.wish) {
        introduced.current.add(turn.wish); // she is just saying it
        onWish(turn.wish);
      }
    },
  });
  const { engine, call, lang, known } = view;
  const asking = known && view.chosen === null;
  // At the solar system she sees which planet they flew to, whether by a touch or a button, and says something about it.
  const seeing = place !== "solar" || look === "all" ? null : look === "near" ? `near:${body}` : look;
  const topic = place && known ? (asking ? ASKING : (seeing ?? place)) : null; // what she has to say here

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), NOTE);
    return () => clearTimeout(t);
  }, [note]);

  useEffect(() => {
    if (!known) return;
    let gone = false;
    apiFetch(`/hall/places?lang=${lang}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`status ${res.status}`);
        const at = (await res.json()) as Lines;
        if (!gone) setLines({ lang, at });
      })
      .catch(() => !gone && setLines("failed"));
    return () => {
      gone = true;
    };
  }, [apiFetch, known, lang]);
  const ready = lines && lines !== "failed" && lines.lang === lang ? lines.at : null;

  // What is still to be said aloud, and whether what is being said now is such an introduction.
  const due = useRef<PlaceId | null>(null);
  const telling = useRef(false);
  const tapped = useTapped(self, useCallback(() => void (due.current = null), []));

  useEffect(() => {
    if (!shown || !topic) {
      if (telling.current) engine.hush(); // they walked on: the rest of it is of no use
      if (due.current) introduced.current.delete(due.current); // never said: it is for the next time
      due.current = null;
      return;
    }
    if (!ready?.[topic]) return; // an API older than the page may not know the place
    /* eslint-disable react-hooks/set-state-in-effect -- arriving somewhere is an event, and only the scene knows of it */
    setSaid(null);
    if (introduced.current.has(topic)) return setFirst(null);
    introduced.current.add(topic);
    setFirst(topic);
    /* eslint-enable react-hooks/set-state-in-effect */
    due.current = topic;
  }, [engine, shown, topic, ready]);

  useEffect(() => {
    if (call.phase !== "speaking") {
      if (telling.current && (place === "door" || place === "solar")) setFirst(null);
      telling.current = false;
    }
    if (!shown || !tapped || !topic || !ready?.[topic] || due.current !== topic) return;
    if (call.phase !== "idle" && call.phase !== "listening") return; // when they are done, this runs again
    due.current = null;
    if (quiet) return;
    const { line, audio_url, language_code } = ready[topic];
    telling.current = engine.tell({ url: audio_url, text: line, lang: language_code });
  }, [engine, call.phase, shown, tapped, ready, place, topic, quiet]);

  // Over to the reading panel, where the same sphere is waiting; anywhere else she only fades.
  const wasShown = useRef(false);
  const sent = useRef(false); // by the button just now
  useEffect(() => {
    if (shown) {
      wasShown.current = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAsleep(false);
      return;
    }
    if (!wasShown.current) return;
    wasShown.current = false;
    engine.end();
    setOpen(null);
    const frame = requestAnimationFrame(() => {
      const to = document.querySelector("main [data-sphere]")?.getBoundingClientRect();
      const from = globe.current?.getBoundingClientRect();
      if (!to || !from?.width || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const there = `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.top + to.height / 2 - from.top - from.height / 2}px) scale(${to.width / from.width})`;
      globe.current!.animate([{ transform: "none", opacity: 1 }, { transform: there, opacity: 1, offset: 0.75 }, { transform: there, opacity: 0 }], { duration: GLIDE, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    });
    const t = setTimeout(() => setAsleep(true), GLIDE);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(t);
    };
  }, [engine, globe, shown]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || call.phase === "thinking") return;
    due.current = null;
    engine.type(text);
    setText("");
  };
  const answered = useRef(false); // her question just now: its buttons are gone, and the keyboard with them
  const speakIn = (code: LanguageCode) => {
    answered.current = asking;
    if (telling.current) engine.hush(); // she needn't finish it in the old one
    if (topic) introduced.current.delete(topic); // to be heard in the new language at once
    view.setLang(code);
  };
  const toggleQuiet = () => {
    localStorage.setItem(KEPT_QUIET, quiet ? "0" : "1");
    if (!quiet && telling.current) engine.hush();
    setQuiet(!quiet);
  };

  const beside = place === "book" || (place === "solar" && fits); // an open book, or the planets, take the middle: her words stand over her, clear of them
  // On a narrow screen her words would lie over the very books they are to choose from.
  const inTheWay = (place === "door" || place === "solar") && !said && !open && !note && call.phase === "idle" && (first !== topic || quiet);
  const talking = call.phase === "hearing" || call.phase === "thinking";
  const words = said?.line ?? (topic && ready?.[topic] ? (first === topic ? ready[topic].line : ready[topic].short) : asking && place ? ASK : lines === "failed" && place ? "I can’t reach the library’s records right now." : "");
  const script = indicProps(words);
  return (
    <>
      {onStand && !away && (
        <button
          type="button"
          // The keyboard goes on from the button that sent her away.
          ref={(el) => {
            if (el && sent.current) el.focus({ preventScroll: true });
            sent.current = false;
          }}
          onClick={onCall}
          className={cn(PILL, "dark fixed bottom-48 left-4 z-20 animate-in gap-2.5 text-foreground delay-300 duration-500 fill-mode-both fade-in-0 motion-reduce:animate-none md:bottom-20 md:left-7")}
        >
          <span aria-hidden className="size-4 rounded-full bg-[radial-gradient(circle_at_32%_28%,var(--sphere-magenta),var(--sphere-violet)_45%,var(--sphere-blue)_80%)] shadow-[0_0_0.6rem_var(--sphere-violet)]" />
          Call Smriti
        </button>
      )}
      <aside ref={self} aria-label="Smriti, your guide" inert={!shown} style={place === "solar" && !fits ? { bottom: "42dvh" } : undefined} className="dark pointer-events-none fixed bottom-48 left-1 z-20 text-foreground select-none md:bottom-16 md:left-4">
        <div ref={drift} className={cn("flex will-change-transform", beside ? "flex-col-reverse items-start" : "items-center")}>
          <div ref={globe} className={cn("relative shrink-0 rounded-full transition-opacity duration-300 *:pointer-events-auto", !shown && "opacity-0 *:pointer-events-none")}>
            <SphereButton view={view} glass={GLASS} asleep={asleep} className="size-28 md:size-48" />
            <button type="button" aria-label="Send Smriti back to her stand" title="Back to your stand, Smriti" onClick={() => {
              sent.current = true;
              onDismiss();
            }} className="absolute top-0.5 right-0.5 inline-flex size-9 cursor-pointer items-center justify-center rounded-full bg-background/65 text-foreground/85 outline-none backdrop-blur-sm transition-colors duration-[var(--duration-fast)] hover:bg-background/90 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:top-5 md:right-5 md:size-8">
              <X aria-hidden className="size-4" />
            </button>
          </div>
          {shown && (words || talking || call.live) && (
            <div className={cn("pointer-events-auto animate-in rounded-2xl bg-background/70 px-4 pt-3 pb-1.5 shadow-lg backdrop-blur-md duration-500 fade-in-0 slide-in-from-left-2 motion-reduce:animate-none", inTheWay && "max-md:hidden", beside ? "-mb-3 w-64" : "-ml-1 w-[min(20rem,calc(100vw-8.5rem))] md:-ml-4")}>
              {talking ? (
                <Caption view={view} className="line-clamp-4 min-h-6 text-[0.875rem] leading-relaxed md:text-[0.9375rem]" />
              ) : (
                <p aria-live="polite" lang={script.lang} className={cn("text-[0.875rem] leading-relaxed text-pretty md:text-[0.9375rem]", script.className)}>
                  {words}
                </p>
              )}
              {said?.general && !talking && <p className="mt-1 text-xs text-muted-foreground">From general knowledge, not the library’s records</p>}
              {note && (
                <p role="alert" className="mt-1.5 text-xs text-partial">
                  {note}
                </p>
              )}
              {open === "type" && (
                <form className="mt-2.5 flex gap-2" onSubmit={submit}>
                  <input
                    autoFocus
                    aria-label="Ask Smriti about the library"
                    value={text}
                    maxLength={2000}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Escape") return;
                      e.preventDefault(); // it closes this, and doesn't walk them back
                      setOpen(null);
                    }}
                    placeholder="Take me to Mystery"
                    className="h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:text-[0.875rem]"
                  />
                  <Button type="submit" busy={call.phase === "thinking"} busyLabel="…" disabled={!text.trim()} className="h-10 w-auto shrink-0 px-3.5">
                    Ask
                  </Button>
                </form>
              )}
              {(asking || open === "language") && <Languages value={view.chosen} onChoose={speakIn} className="mt-2.5 justify-start" />}
              <div role="group" aria-label="Talk with Smriti" className="mt-1 -ml-2 flex min-h-11 items-center">
                {!call.live && (
                  <button type="button" aria-label="Talk" title="Talk" onClick={() => {
                    due.current = null;
                    engine.hush();
                    void engine.start();
                  }} className={ROUND}>
                    <Mic aria-hidden className="size-4" />
                  </button>
                )}
                <button type="button" aria-label="Type" title="Type" aria-expanded={open === "type"} onClick={() => setOpen(open === "type" ? null : "type")} className={ROUND}>
                  <Keyboard aria-hidden className="size-4" />
                </button>
                {!asking && (
                  <button
                    ref={(el) => {
                      if (el && answered.current && document.activeElement === document.body) el.focus({ preventScroll: true });
                      if (el) answered.current = false;
                    }}
                    type="button" aria-label="Language" title="Language" aria-expanded={open === "language"} onClick={() => setOpen(open === "language" ? null : "language")} className={ROUND}>
                    <LanguagesIcon aria-hidden className="size-4" />
                  </button>
                )}
                <button type="button" aria-pressed={!quiet} aria-label="Introduce places aloud" title={quiet ? "Introduce places aloud" : "Introduce places in writing only"} onClick={toggleQuiet} className={ROUND}>
                  {quiet ? <VolumeX aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}
                </button>
                {(call.live || call.phase === "thinking") && <Status view={view} thinking="Thinking" className="ml-auto pl-2 text-xs" />}
              </div>
              {call.live && (
                <div className="pb-2">
                  <Controls view={view} />
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
