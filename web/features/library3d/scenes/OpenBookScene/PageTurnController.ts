import { gsap } from "gsap";

import { closing, opening, turnFor } from "./leaf";
import type { BookState } from "./pageBlock";

/** What the controller needs from whoever draws the book. */
export type Stagehand = {
  draw: () => void;
  /** pages printed so far, counted from the first right-hand one */
  pages: () => number;
  /** one page fills the picture instead of two */
  single: () => boolean;
  /** leaves on the left, each time a turn is done */
  onTurned: (turned: number, focus: number) => void;
};

export type Turner = { /** 1 on, -1 back */ step: (way: 1 | -1) => void; /** open it at a printed page, however far; the first is 0 */ goTo: (page: number) => void };

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Opens the book, turns its leaves and shuts it again, one movement at a time. It only changes numbers;
    pageBlock.ts and pull.ts make shapes of them. */
export class PageTurnController implements Turner {
  /** `open` and `focus` are pull.ts's. `last` is the leaf count on the left once a bundle that goes over as one has landed there. */
  readonly state: BookState & { open: number; focus: number; last: number } = { cover: 0, turned: 0, leaf: null, open: 0, focus: 0, last: 0 };
  private timeline: gsap.core.Timeline | null = null;
  private held: 1 | -1 | null = null;
  private wanted: number | null = null; // where to go once this movement is over
  private phase: "shut" | "opening" | "open" | "closing" = "shut";
  private shut: (() => void) | null = null;

  constructor(private stage: Stagehand) {}

  private play(build: (tl: gsap.core.Timeline) => void, done: () => void) {
    this.timeline?.kill();
    const tl = gsap.timeline({
      onUpdate: this.stage.draw,
      onComplete: () => {
        this.timeline = null;
        done();
      },
    });
    this.timeline = tl;
    build(tl);
    if (still()) tl.progress(1);
  }

  /** The cover swings back, the first leaf follows, and the facts of the book lie open. */
  open() {
    if (this.phase !== "shut") return;
    this.phase = "opening";
    const { state } = this;
    const way = { c: 0 };
    const focus = this.stage.single() ? -1 : 0;
    state.focus = -focus; // the first page to see is the right one
    this.play(
      (tl) =>
        tl
          .to(state, { open: 1, duration: 1.5, ease: "power2.inOut" }, 0)
          .to(way, { c: 1, duration: 2.7, ease: "sine.inOut", onUpdate: () => this.follow(opening(way.c)) }, 0.1)
          .to(state, { focus, duration: 1.3, ease: "sine.inOut" }, 1.4),
      () => {
        this.phase = "open";
        this.settle(1);
      },
    );
  }

  private follow({ cover, leaf }: { cover: number; leaf: number }) {
    this.state.cover = cover;
    this.state.leaf = leaf > 0 ? leaf : null;
  }

  private settle(turned: number) {
    Object.assign(this.state, { turned, leaf: null, last: 0 });
    this.stage.onTurned(turned, this.state.focus);
    this.stage.draw();
    this.goOn();
  }

  private goOn() {
    const page = this.wanted;
    this.wanted = null;
    if (page !== null && this.phase === "open") this.goTo(page);
  }

  goTo(page: number) {
    if (this.phase === "closing") return;
    if (this.phase !== "open" || this.timeline || this.held) {
      this.wanted = page;
      return;
    }
    const { state } = this;
    const target = Math.ceil(page / 2);
    const focus = this.stage.single() ? (page % 2 ? -1 : 1) : 0;
    if (target === state.turned) {
      if (focus !== state.focus) this.look(focus);
      return;
    }
    // All the leaves between go over as one.
    const on = target > state.turned;
    state.last = Math.max(target, state.turned);
    state.turned = Math.min(target, state.turned);
    state.leaf = on ? 0 : 1;
    this.play((tl) => tl.to(state, { leaf: on ? 1 : 0, duration: 1.15, ease: "sine.inOut" }, 0).to(state, { focus, duration: 1.15, ease: "sine.inOut" }, 0), () => this.settle(target));
  }

  /** Move the eye to the other page of the spread. */
  private look(focus: number) {
    const { state } = this;
    this.play(
      (tl) => tl.to(state, { focus, duration: 0.45, ease: "power2.inOut" }),
      () => {
        this.stage.onTurned(state.turned, state.focus);
        this.goOn();
      },
    );
  }

  /** The window changed its shape: one page or two. */
  fit() {
    if (this.phase !== "open" || this.timeline) return;
    this.state.focus = this.stage.single() ? this.state.focus || -1 : 0;
  }

  can(way: 1 | -1) {
    if (this.phase !== "open") return false;
    return way > 0 ? this.stage.pages() > 2 * this.state.turned + 1 : this.state.turned > 0;
  }

  step(way: 1 | -1) {
    if (this.phase !== "open" || this.timeline || this.held) return;
    const { state } = this;
    // On a narrow screen the eye first moves to the other page of the spread.
    if (this.stage.single() && state.focus !== way && (way < 0 ? state.turned > 0 : this.stage.pages() > 2 * state.turned)) {
      this.look(way);
      return;
    }
    if (!this.can(way)) return;
    this.lift(way);
    this.finish(way > 0 ? 1 : 0, 1.05, "sine.inOut");
  }

  /** The moving leaf is on neither side. */
  private lift(way: 1 | -1) {
    if (way < 0) this.state.turned -= 1;
    this.state.leaf = way > 0 ? 0 : 1;
  }

  private finish(to: 0 | 1, duration: number, ease: string) {
    const { state } = this;
    this.play(
      (tl) => {
        tl.to(state, { leaf: to, duration, ease }, 0);
        if (this.stage.single()) tl.to(state, { focus: to ? -1 : 1, duration, ease: "sine.inOut" }, 0);
      },
      () => this.settle(state.turned + to),
    );
  }

  /** Take a leaf by its edge. */
  grab(way: 1 | -1) {
    if (this.timeline || this.held || !this.can(way)) return false;
    this.lift(way);
    this.held = way;
    this.stage.draw();
    return true;
  }
  /** Carry its edge `part` of the way over to the left. */
  drag(part: number) {
    if (!this.held) return;
    gsap.to(this.state, { leaf: turnFor(part), duration: 0.16, ease: "power2.out", overwrite: "auto", onUpdate: this.stage.draw });
  }
  drop() {
    if (!this.held) return;
    const [way, leaf] = [this.held, this.state.leaf ?? 0];
    this.held = null;
    gsap.killTweensOf(this.state, "leaf");
    const to = way > 0 ? (leaf > 0.4 ? 1 : 0) : leaf < 0.6 ? 0 : 1;
    this.finish(to, 0.25 + 0.7 * Math.abs(to - leaf), "power1.out");
  }

  /** Shut it from wherever it is, then say so. A leaf in the air is laid down first. */
  close(done: () => void) {
    this.shut = done;
    if (this.phase === "closing") return;
    if (this.phase === "shut") return this.isShut();
    const { state } = this;
    const reopened = this.phase === "opening";
    this.wanted = null;
    this.phase = "closing";
    this.held = null;
    gsap.killTweensOf(state);
    if (reopened) return this.reverse();
    if (state.leaf === null) return this.shutAll();
    const to = state.leaf > 0.5 ? 1 : 0;
    this.play(
      (tl) => tl.to(state, { leaf: to, duration: 0.28, ease: "power1.out" }),
      () => {
        this.settle(to ? state.last || state.turned + 1 : state.turned);
        this.shutAll();
      },
    );
  }

  /** Everything turned so far goes back as one leaf, and the cover after it. */
  private shutAll() {
    const { state } = this;
    const bundle = state.turned > 0;
    state.last = state.turned;
    state.turned = 0;
    if (bundle) state.leaf = 1;
    const way = { c: 0 };
    this.play(
      (tl) =>
        tl
          .to(way, {
            c: 1, duration: 1.45, ease: "sine.inOut",
            onUpdate: () => {
              const { cover, leaf } = closing(way.c);
              state.cover = cover;
              state.leaf = bundle && leaf > 0 ? leaf : null;
            },
          }, 0)
          .to(state, { open: 0, duration: 1.1, ease: "power2.inOut" }, 0.45)
          .to(state, { focus: 0, duration: 1, ease: "sine.inOut" }, 0),
      () => this.isShut(),
    );
  }

  /** Not fully open yet: the leaf lies down, then the cover. */
  private reverse() {
    const { state } = this;
    const leaf = state.leaf ?? 0;
    this.play(
      (tl) => {
        if (leaf) tl.to(state, { leaf: 0, duration: 0.2 + 0.4 * leaf, ease: "sine.inOut" });
        tl.to(state, { cover: 0, duration: 0.25 + 0.6 * state.cover, ease: "sine.inOut" }).to(state, { open: 0, focus: 0, duration: 0.3 + 0.6 * state.open, ease: "power2.inOut" }, "<");
      },
      () => this.isShut(),
    );
  }

  private isShut() {
    Object.assign(this.state, { cover: 0, turned: 0, leaf: null, open: 0, focus: 0, last: 0 });
    this.phase = "shut";
    this.stage.draw();
    const done = this.shut;
    this.shut = null;
    done?.();
  }

  dispose() {
    this.wanted = null;
    this.timeline?.kill();
    gsap.killTweensOf(this.state);
    this.shut = null;
  }
}
