import { type Body, clamp, dayAt, dayOf, venusBetween } from "./planets.ts";

/** The solar system on its table, in the hands of a reader or of Smriti: which day it is there, how fast time runs, and what is
    looked at. No drawing here, and no React: SolarStage.ts draws it, SolarPanel.tsx has its buttons. */

/** The whole of it; one body, close by; Venus before the Sun, seen from the Earth; or a star that shifts. */
export type Look = "all" | "near" | "transit" | "star";

/** Days in a second, for each step of the slider to either side of standing still. */
export const PACES = [0, 1, 14, 60, 365];
const USUAL = 2;
/** Close by, a day is long: its moons are seen going round, and its night coming. */
const SLOWER: Record<Body, number> = { sun: 0.3, mercury: 0.12, venus: 0.12, earth: 0.01, moon: 0.1, mars: 0.06, jupiter: 0.035, saturn: 0.06, uranus: 0.06, neptune: 0.06 };
const TRANSIT = { on: dayOf(new Date(Date.UTC(2012, 5, 6))), days: 13, pace: 2.4 };

export const JANUARY = dayOf(new Date(Date.UTC(2027, 0, 4, 12))); // the Earth stands to one side of the way to the star, and half a year later to the other

const LOOK_S = 1.9; // seconds to come close, or away
const JUMP_S = 2.6; // and to another date
export const EARLIEST = dayOf(new Date(Date.UTC(1600, 0, 1, 12)));
export const LATEST = dayOf(new Date(Date.UTC(2200, 0, 1, 12)));

/** What can be asked for in words, too: api/hall_guide.py has the same list. */
export const WISHES = ["near:sun", "near:mercury", "near:venus", "near:earth", "near:moon", "near:mars", "near:jupiter", "near:saturn", "near:uranus", "near:neptune", "back", "faster", "slower", "stop", "go", "backwards", "transit", "star", "today"] as const;

export class Solar {
  day: number;
  /** a step of PACES, below 0 for backwards */
  pace = USUAL;
  going = true;
  look: Look = "all";
  body: Body = "earth";
  /** how far the eyes have come to what they look at, 0..1; from what they looked at before */
  close = 1;
  before: { look: Look; body: Body } = { look: "all", body: "earth" };
  /** how far the near star is pushed away, 0..1 */
  far = 0.12;
  /** a planet is in the reader's hand */
  held: Body | null = null;
  private jump: { from: number; to: number; t: number } | null = null;
  private left: { day: number; going: boolean; pace: number } | null = null; // as it was before Venus or the star
  private listeners = new Set<() => void>();
  private watchers = new Set<() => void>();
  private still: boolean;

  /** `still` for readers who asked for less motion: nothing runs by itself, and every change is done at once. */
  constructor(today = new Date(), still = false) {
    this.day = dayOf(today);
    this.still = still;
    this.going = !still;
    this.now = this.facing();
  }
  calm(still: boolean) {
    this.still = still;
    if (still) this.going = false;
    this.tell();
  }

  /** What the page needs to know, a new object whenever any of it changes. The day has its own way out: `watch`. */
  readonly facts = () => this.now;
  private now = this.facing();
  private facing() {
    const { pace, going, look, body, far, rate } = this;
    return { pace, going, look, body, far, rate };
  }
  readonly subscribe = (tell: () => void) => {
    this.listeners.add(tell);
    return () => void this.listeners.delete(tell);
  };
  /** Called after every step, for what is written anew each time. */
  readonly watch = (tell: () => void) => {
    this.watchers.add(tell);
    return () => void this.watchers.delete(tell);
  };
  private tell() {
    this.watchers.forEach((w) => w());
    const now = this.facing();
    if (Object.entries(now).every(([k, v]) => this.now[k as keyof typeof now] === v)) return;
    this.now = now;
    this.listeners.forEach((l) => l());
  }

  /** The page around the picture has changed: it is drawn again, also when nothing moves. */
  redraw() {
    this.listeners.forEach((l) => l());
  }

  /** Days that go by in a second now. */
  get rate() {
    if (this.look === "transit") return TRANSIT.pace * Math.sign(this.pace || 1);
    const days = PACES[Math.abs(this.pace)] * Math.sign(this.pace);
    return this.look === "near" ? days * SLOWER[this.body] : days;
  }

  /** `dt` seconds later. */
  tick(dt: number) {
    const by = Math.min(dt, 0.1);
    if (this.jump) {
      this.jump.t = this.still ? 1 : Math.min(1, this.jump.t + by / JUMP_S);
      const { from, to, t } = this.jump;
      this.day = from + (to - from) * (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
      if (t === 1) this.jump = null;
    } else if (this.going && !this.held && this.look !== "star") this.day += this.rate * by;
    if (this.look === "transit" && !this.jump) {
      const middle = venusBetween(TRANSIT.on);
      if (Math.abs(this.day - middle) > TRANSIT.days) this.day = middle - Math.sign(this.day - middle) * TRANSIT.days; // over and over
    }
    if (this.day > LATEST || this.day < EARLIEST) {
      this.day = clamp(this.day, EARLIEST, LATEST);
      this.going = false;
    }
    this.close = this.still ? 1 : Math.min(1, this.close + by / LOOK_S);
    this.tell();
  }

  /** Something still moves of itself, so the picture has to be drawn again. */
  get moving() {
    return (this.going && this.pace !== 0 && this.look !== "star") || this.close < 1 || this.jump !== null || this.held !== null;
  }

  private lookAt(look: Look, body: Body = this.body) {
    if (this.look === look && this.body === body) return;
    this.before = { look: this.look, body: this.body };
    this.close = 0;
    const special = (l: Look) => l === "transit" || l === "star";
    if (special(look) && !special(this.look)) this.left = { day: this.day, going: this.going, pace: this.pace };
    if (!special(look) && special(this.look) && this.left) {
      this.jump = null;
      Object.assign(this, this.left);
      this.left = null;
    }
    [this.look, this.body] = [look, body];
  }

  near(body: Body) {
    this.lookAt("near", body);
    this.tell();
  }
  back() {
    this.lookAt("all");
    this.tell();
  }
  transit() {
    this.lookAt("transit");
    this.pace = Math.abs(this.pace || 1);
    this.day = venusBetween(TRANSIT.on) - TRANSIT.days * 0.75;
    this.going = !this.still;
    if (this.still) this.day = venusBetween(TRANSIT.on) - 2;
    this.tell();
  }
  star() {
    this.lookAt("star");
    this.far = 0.12;
    this.day = JANUARY;
    this.tell();
  }
  /** January to July, 0..1, while the star is looked at. */
  season(part: number) {
    this.day = JANUARY + clamp(part) * 182.6;
    this.tell();
  }
  /** How far the year has come from January to July, 0..1. */
  get part() {
    return clamp((this.day - JANUARY) / 182.6);
  }
  push(far: number) {
    this.far = clamp(far);
    this.tell();
  }

  setPace(pace: number) {
    this.pace = clamp(Math.round(pace), 1 - PACES.length, PACES.length - 1);
    this.going = this.pace !== 0;
    this.tell();
  }
  toggle(going = !this.going) {
    if (going && this.pace === 0) this.pace = USUAL;
    this.going = going;
    this.tell();
  }
  goTo(day: number) {
    if (!Number.isFinite(day)) return;
    if (this.look === "transit" || this.look === "star") this.back();
    this.going = false; // they want to see that day
    this.jump = { from: this.day, to: clamp(day, EARLIEST, LATEST), t: 0 };
    this.tell();
  }

  /** A planet in the reader's hand, led to a place in the model's own lengths; and let go again. */
  lead(body: Body, x: number, z: number) {
    if (body === "sun") return;
    this.held = body;
    this.jump = null;
    let day = clamp(dayAt(body, this.day, x, z), EARLIEST, LATEST);
    if (this.look === "star") {
      day = clamp(day, JANUARY, JANUARY + 182.6);
    }
    this.day = day;
    this.tell();
  }
  drop() {
    this.held = null;
    this.tell();
  }

  /** What Smriti understood: one of WISHES, or "date:1998-03-05". */
  wish(what: string) {
    if (what.startsWith("date:")) {
      const date = new Date(`${what.slice(5)}T12:00:00Z`);
      return this.goTo(dayOf(date));
    }
    if (what.startsWith("near:")) return this.near(what.slice(5) as Body);
    const way = this.pace < 0 ? -1 : 1;
    switch (what as (typeof WISHES)[number]) {
      case "back":
        return this.back();
      case "transit":
        return this.transit();
      case "star":
        return this.star();
      case "today":
        return this.goTo(dayOf(new Date()));
      case "stop":
        return this.toggle(false);
      case "go":
        if (way < 0) this.pace = -this.pace;
        return this.toggle(true);
      case "backwards":
        return this.setPace(-Math.max(1, Math.abs(this.pace)));
      case "faster":
      case "slower":
        return this.setPace(way * clamp(Math.abs(this.pace) + (what === "faster" ? 1 : -1), 1, PACES.length - 1));
    }
  }
}

/** "14 days a second", or how it is said for much slower and faster. */
export function paceName(rate: number) {
  const days = Math.abs(rate);
  if (!days) return "Time stands still";
  const way = rate < 0 ? " back" : "";
  const many = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}${way} a second`;
  if (days < 1 / 24) return many(Math.max(1, Math.round(days * 1440)), "minute");
  if (days < 1) return many(Math.max(1, Math.round(days * 24)), "hour");
  if (days < 45) return many(Math.round(days), "day");
  if (days < 330) return many(Math.round(days / 30.4), "month");
  return many(Math.round(days / 365.25), "year");
}
