"use client";

import { ArrowLeft, CalendarDays, Pause, Play, Sparkles, Telescope } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import Calendar from "@/components/kokonutui/calendar";
import { cn } from "@/lib/utils";

import { PLANET_FACTS } from "../data/planetFacts";
import { solarEye } from "../scenes/SolarScene/eye";
import { BODIES, type Body, dateOf, dayOf, FAR_STARS, shiftOf } from "../scenes/SolarScene/planets";
import { EARLIEST, JANUARY, LATEST, PACES, paceName, type Solar } from "../scenes/SolarScene/solar";
import { PANEL, usePanelFits } from "./panel";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
const SMOOTH = "transition-colors duration-[var(--duration-fast)]";
const CHIP = `inline-flex min-h-9 cursor-pointer items-center rounded-full border border-border bg-background/40 px-3.5 text-[0.8125rem] ${SMOOTH} hover:border-input hover:bg-background/80 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground ${FOCUS}`;
const WIDE = `flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl border border-border bg-background/40 px-4 py-2 text-left text-sm ${SMOOTH} hover:border-input hover:bg-background/80 ${FOCUS}`;
const SLIDER = `h-9 w-full min-w-0 cursor-pointer accent-[var(--primary)] ${FOCUS}`;

const name = (b: Body) => b[0].toUpperCase() + b.slice(1);

const written = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const iso = (day: number) => dateOf(day).toISOString().slice(0, 10);

/** The day it is there, written anew at every step without asking React. */
function Today({ solar }: { solar: Solar }) {
  const at = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const write = () => {
      const text = written.format(dateOf(solar.day));
      if (at.current && at.current.textContent !== text) at.current.textContent = text;
    };
    write();
    return solar.watch(write);
  }, [solar]);
  return <p ref={at} className="font-serif text-[1.375rem] leading-tight tabular-nums" />;
}

/** Any day from 1600 to 2199, such as a birthday: the calendar opens under the field, and the day chosen in it is gone to. */
function WhichDay({ solar }: { solar: Solar }) {
  const [open, setOpen] = useState<string | null>(null); // the day it opened at
  const [chosen, setChosen] = useState<string | null>(null);
  const field = useRef<HTMLButtonElement>(null);
  const calendar = useRef<HTMLDivElement>(null);
  const close = () => {
    setOpen(null);
    field.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (open === null) return;
    calendar.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // it alone is shut
      e.stopImmediatePropagation();
      setOpen(null);
      field.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);
  return (
    <div className="mt-1.5">
      <div className="flex items-center gap-2">
        <button ref={field} type="button" aria-expanded={open !== null} onClick={() => setOpen(open === null ? iso(solar.day) : null)} className={cn("flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-full border border-border bg-background/50 pr-3 pl-4 text-left text-[0.8125rem] hover:border-input aria-expanded:border-input", SMOOTH, FOCUS)}>
          <span className={cn("truncate", !chosen && "text-muted-foreground")}>{chosen ? written.format(new Date(chosen)) : "Your birthday, or any day"}</span>
          <CalendarDays aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </button>
        <button
          type="button"
          onClick={() => {
            setChosen(null);
            setOpen(null);
            solar.wish("today");
          }}
          className={cn(CHIP, "h-10 shrink-0")}
        >
          Today
        </button>
      </div>
      {open !== null && (
        <div ref={calendar} className="mt-2 animate-in scroll-mb-4 border-t border-border/60 pt-2 duration-200 fade-in-0 slide-in-from-top-1 motion-reduce:animate-none">
          <Calendar
            value={chosen}
            opening={open}
            min={iso(EARLIEST)}
            max={iso(LATEST - 1)}
            onChoose={(day) => {
              setChosen(day);
              close();
              solar.goTo(dayOf(new Date(`${day}T12:00:00Z`)));
            }}
          />
        </div>
      )}
    </div>
  );
}

/** What a telescope on the Earth shows: the far stars stand still, and the near one slides across them. */
function Eyepiece({ solar, far }: { solar: Solar; far: number }) {
  const star = useRef<SVGGElement>(null);
  const R = 0.082;
  useLayoutEffect(() => {
    const move = () => star.current?.setAttribute("transform", `translate(${shiftOf(solar.day, solar.far)} 0)`);
    move();
    return solar.watch(move);
  }, [solar]);
  const swing = Math.abs(shiftOf(JANUARY, far));
  return (
    <figure className="flex items-center gap-4">
      <svg viewBox={`${-R} ${-R} ${2 * R} ${2 * R}`} className="size-36 shrink-0 rounded-full bg-[#05060b] shadow-[inset_0_0_24px_#000,0_0_0_3px_oklch(0.32_0.01_70),0_0_0_5px_oklch(0.2_0.01_70)] max-lg:size-28" role="img" aria-label={`Through the telescope the near star slides ${swing < 0.0015 ? "no more" : "from side to side"}.`}>
        {FAR_STARS.map(([x, y, big]) => (
          <circle key={x} cx={x} cy={-y} r={0.0006 + 0.0011 * big} fill="#dfe8ff" opacity={0.35 + 0.6 * big} />
        ))}
        {[-swing, swing].map((x) => (
          <circle key={Math.sign(x)} cx={x} cy={0} r={0.0052} fill="none" stroke="#f3b562" strokeWidth={0.0007} strokeDasharray="0.0022 0.0018" opacity={0.7} />
        ))}
        <g ref={star}>
          <circle r={0.009} fill="#ff9d3c" opacity={0.18} />
          <circle r={0.0036} fill="#ffd08a" />
        </g>
      </svg>
      <figcaption className="text-[0.8125rem] leading-relaxed text-muted-foreground">Through the telescope. The rings mark where the near star is seen in January and in July.</figcaption>
    </figure>
  );
}

function StarControls({ solar, far }: { solar: Solar; far: number }) {
  const season = useRef<HTMLInputElement>(null);
  const id = useId();
  // The Earth may be moved in the picture, too.
  useLayoutEffect(() => {
    const follow = () => {
      if (season.current) season.current.value = String(solar.part);
    };
    follow();
    return solar.watch(follow);
  }, [solar]);
  return (
    <>
      <Eyepiece solar={solar} far={far} />
      <div>
        <label htmlFor={`${id}-season`} className="text-sm">
          Move the Earth
        </label>
        <input ref={season} id={`${id}-season`} type="range" min={0} max={1} step={0.005} defaultValue={0} onChange={(e) => solar.season(Number(e.target.value))} className={SLIDER} />
        <div aria-hidden className="-mt-1 flex justify-between text-xs text-muted-foreground">
          <span>January</span>
          <span>July</span>
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-far`} className="text-sm">
          Push the star away
        </label>
        <input id={`${id}-far`} type="range" min={0} max={1} step={0.005} value={far} onChange={(e) => solar.push(Number(e.target.value))} className={SLIDER} />
        <div aria-hidden className="-mt-1 flex justify-between text-xs text-muted-foreground">
          <span>Near</span>
          <span>As far as the others</span>
        </div>
      </div>
    </>
  );
}

/** What there is to know about the one they are close to. */
function Facts({ body }: { body: Body }) {
  const { figures, facts } = PLANET_FACTS[body];
  return (
    <div key={body} className="grid animate-in gap-4 duration-500 fade-in-0 motion-reduce:animate-none">
      <dl className="grid grid-cols-2 gap-1.5">
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-background/40 px-3.5 py-2">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 text-sm font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h3 className="font-serif text-base">Did you know?</h3>
        <ul className="mt-1.5 grid gap-2">
          {facts.map((fact) => (
            <li key={fact} className="flex gap-2.5 text-sm leading-relaxed text-foreground/85">
              <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-[var(--sphere-violet)]" />
              {fact}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Everything that can be done at the solar system, for the hand, the keyboard and the screen reader. In the picture itself a
    touch flies to a planet, pulling one takes time along, and pulling anywhere else turns it all. */
export default function SolarPanel({ solar }: { solar: Solar }) {
  const fits = usePanelFits();
  const { look, body, going, pace, rate, far } = useSyncExternalStore(solar.subscribe, solar.facts, solar.facts);
  const self = useRef<HTMLElement>(null);

  // The picture keeps clear of this panel: solarEye is read by the camera.
  useLayoutEffect(() => {
    const el = self.current!;
    const measure = () => {
      solarEye.aside.x = fits ? PANEL : 0;
      solarEye.aside.y = fits ? 110 : el.offsetHeight; // Smriti floats at the foot of a wide picture
      solar.redraw();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [fits, solar]);
  useEffect(() => {
    self.current?.scrollTo({ top: 0 }); // in braces: it gives back a promise, which is no way to clean up
  }, [look, body]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || solar.look === "all" || self.current?.querySelector("[data-own-keys]")) return;
      e.preventDefault(); // first back to the whole of it, then back to the hall
      solar.back();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [solar]);

  const line = {
    all: "Pull a planet along its way, and all the others go with it. Touch one to fly there.",
    near: PLANET_FACTS[body].line,
    transit: "6 June 2012: Venus passes before the Sun, seen from the Earth. It took about six hours, and won’t happen again until December 2117. Here it goes slower, and Venus is drawn larger.",
    star: far > 0.97 ? "Now it is as far as all the others, and nothing shifts. Real stars are so far away that this is almost how they look." : "The Earth moves, so a near star seems to shift against the far ones. The farther it is, the less. In 1838 Friedrich Bessel first measured it.",
  }[look];
  const title = look === "near" ? name(body) : look === "transit" ? "Venus crosses the Sun" : look === "star" ? "Why a star shifts" : "The Solar System";

  return (
    <section
      ref={self}
      aria-label="The solar system"
      className={cn(
        "pointer-events-auto flex animate-in flex-col gap-4 overflow-y-auto bg-background/65 backdrop-blur-xl duration-700 select-text fade-in-0 motion-reduce:animate-none",
        fits ? "absolute inset-y-0 right-0 z-0 border-l border-border/60 px-5 pt-20 pb-6" : "absolute inset-x-0 bottom-0 max-h-[42dvh] rounded-t-3xl px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]",
      )}
      style={fits ? { width: PANEL } : undefined}
    >
      <header>
        <div className="flex min-h-9 items-center justify-between gap-3">
          <h2 className="font-serif text-2xl leading-tight">{title}</h2>
          {look !== "all" && (
            <button type="button" onClick={() => solar.back()} className={cn(CHIP, "shrink-0 gap-1.5")}>
              <ArrowLeft aria-hidden className="size-3.5" />
              See all of it
            </button>
          )}
        </div>
        <p role="status" className={cn("mt-1.5 text-sm leading-relaxed text-foreground/80", fits && look !== "near" && "min-h-17")}>
          {line}
        </p>
      </header>

      {look === "near" && <Facts body={body} />}

      {look === "star" ? (
        <StarControls solar={solar} far={far} />
      ) : (
        <div role="group" aria-label="Time" className="grid gap-1.5 rounded-2xl border border-border bg-background/40 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <Today solar={solar} />
            <button type="button" aria-label={going ? "Stop time" : "Let time run"} title={going ? "Stop time" : "Let time run"} onClick={() => solar.toggle()} className={cn("grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground hover:bg-primary/90", SMOOTH, FOCUS)}>
              {going ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4 translate-x-px" />}
            </button>
          </div>
          {look !== "transit" && (
            <>
              <input type="range" aria-label="How fast time runs" aria-valuetext={paceName(rate)} min={1 - PACES.length} max={PACES.length - 1} step={1} value={pace} onChange={(e) => solar.setPace(Number(e.target.value))} className={SLIDER} />
              <div className="-mt-1 flex justify-between gap-2 text-xs text-muted-foreground">
                <span aria-hidden>Back</span>
                <span className="text-foreground/80">{going ? paceName(rate) : "Time stands still"}</span>
                <span aria-hidden>On</span>
              </div>
              <WhichDay solar={solar} />
            </>
          )}
        </div>
      )}

      {(look === "all" || look === "near") && (
          <div role="group" aria-label="Fly to" className="flex flex-wrap gap-1.5">
            {BODIES.map((b) => (
              <button key={b} type="button" aria-pressed={look === "near" && body === b} onClick={() => solar.near(b)} className={CHIP}>
                {name(b)}
              </button>
            ))}
          </div>
      )}
      {look === "all" && (
        <div className="grid gap-1.5">
          <button type="button" onClick={() => solar.transit()} className={WIDE}>
            <Sparkles aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            Watch Venus cross the Sun
          </button>
          <button type="button" onClick={() => solar.star()} className={WIDE}>
            <Telescope aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            See why a star shifts
          </button>
        </div>
      )}
      <p className="mt-auto text-xs leading-relaxed text-muted-foreground">
        On each date the planets stand in their real directions from the Sun. Sizes and distances are drawn to be seen.{" "}
        <a href="/library/planets/credits.txt" target="_blank" rel="noreferrer" className={cn("underline underline-offset-2 hover:text-foreground", FOCUS)}>
          Pictures: Solar System Scope, CC BY 4.0
        </a>
      </p>
    </section>
  );
}
