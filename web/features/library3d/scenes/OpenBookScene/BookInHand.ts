import type { RootState } from "@react-three/fiber";
import { gsap } from "gsap";
import * as THREE from "three";

import { type BakedRow, printCover } from "../InteriorScene/bookModel";
import type { Book } from "../InteriorScene/books";
import type { bookLooks } from "../InteriorScene/looks";
import { drawn, type Hands, inHands, isSingle, onShelf, pageWidth, peeking, poseAt, type Pose } from "../InteriorScene/pull";
import { BookRig } from "./BookModel";
import type { Printed } from "./bookPages";
import { BOARD, GUTTER } from "./leaf";
import { PageTurnController } from "./PageTurnController";

const GLOW = 1.4; // times its own light while pointed at
const DRAG = 6; // pixels: more than this pulls the page, less is a click
const SWIPE = 40;

export type Stage = "shelf" | "peek" | "hands";
/** Held a little further off while the cover or a leaf comes past the reader's face. */
const roomFor = ({ cover, leaf }: { cover: number; leaf: number | null }) => 0.13 * Math.sin(Math.PI * cover) + 0.035 * Math.sin(Math.PI * (leaf ?? 0));

type Lamps = { /** the light its cabinet stands in now */ now: () => number; /** and in which a chosen one does */ full: number };

/** One book on its way between its row and the reader: where it is, how far open, and what is printed in it.
    Everything here is numbers and three's own objects; OpenBookScene.tsx puts it in the picture. */
export class BookInHand {
  readonly group = new THREE.Group();
  readonly rig: BookRig;
  readonly turner: PageTurnController;
  private pull = { ...onShelf(), glow: 1, aside: 0 };
  private panel = 0;
  private eye: Pose = { position: new THREE.Vector3(0, 1.6, 2), quaternion: new THREE.Quaternion() };
  private hands: Hands | null = null;
  private timeline: gsap.core.Timeline | null = null;
  private stage: Stage = "shelf";
  private pages: Printed[] = [];
  private family = "";
  /** the page around the picture; set by it */
  onTurned: (turned: number, focus: number) => void = () => {};
  onHome: () => void = () => {};

  constructor(private book: Book, row: BakedRow, count: number, private looks: ReturnType<typeof bookLooks>, private lamps: Lamps, private get: () => RootState) {
    this.rig = new BookRig(book, row, count);
    this.turner = new PageTurnController({
      draw: this.draw,
      pages: () => this.pages.length,
      single: () => this.single(),
      onTurned: (turned, focus) => this.onTurned(turned, focus),
    });
  }

  private single() {
    const { width, height } = this.get().size;
    return isSingle(width, height);
  }

  readonly draw = () => {
    const { pull: p, rig, group } = this;
    const { state } = this.turner;
    const { position, quaternion } = poseAt(this.book, { ...p, open: state.open, focus: state.focus, back: roomFor(state) }, this.eye.position, this.hands);
    group.position.copy(position);
    group.quaternion.copy(quaternion);
    rig.pose(state);
    rig.light(p.held, p.glow, state.cover);
    // It leaves the light of its cabinet. The baked books have nothing on their covers.
    this.looks.set(THREE.MathUtils.lerp(this.lamps.now(), this.lamps.full, p.held), Math.min(1, p.out / 0.05));
    this.get().invalidate();
  };

  /** Listen to the page around the picture. */
  tell(onTurned: BookInHand["onTurned"], onHome: () => void) {
    this.onTurned = onTurned;
    this.onHome = onHome;
  }

  /** Where the reader's eyes and hands are, in the cabinet's own coordinates. */
  private look() {
    const { camera, size } = this.get();
    const cabinet = this.group.parent;
    if (!cabinet || !(camera instanceof THREE.PerspectiveCamera)) return;
    cabinet.updateWorldMatrix(true, false);
    const turned = cabinet.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.eye = { position: cabinet.worldToLocal(camera.position.clone()), quaternion: turned.multiply(camera.quaternion) };
    this.hands = inHands(this.book, this.eye, camera.fov, size.width, size.height, this.panel);
  }

  /** A panel covers this many pixels on the right: make room for it, or take the middle again. */
  setAside(pixels: number) {
    if (!pixels && !this.pull.aside) return;
    if (pixels) this.panel = pixels;
    if (this.stage === "hands") this.look();
    gsap.killTweensOf(this.pull, "aside");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.to(this.pull, { aside: pixels ? 1 : 0, duration: still ? 0 : 0.9, ease: "power2.inOut", overwrite: false, onUpdate: this.draw });
  }

  /** The window has a new shape. */
  refit() {
    if (this.stage !== "hands") return;
    this.look();
    this.turner.fit();
    this.draw();
  }

  /** Set out for a stage from wherever it is. An open book is shut before it goes anywhere. */
  go(stage: Stage) {
    this.stage = stage;
    if (stage !== "shelf") this.look();
    this.timeline?.kill();
    const p = this.pull;
    const tl = gsap.timeline({ paused: true, onUpdate: this.draw, onComplete: () => stage === "shelf" && this.onHome() });
    this.timeline = tl;
    this.draw();
    this.turner.close(() => {
      if (stage === "hands") {
        // drawn from the row, then without a stop into the hands, and there it opens
        if (p.held === 0) tl.to(p, { ...drawn(this.book), duration: 0.42, ease: "power1.in" }).to(p, { glow: 1, duration: 0.42 }, 0);
        tl.to(p, { held: 1, duration: 1 - 0.6 * p.held, ease: "power2.out" }).call(() => this.turner.open());
      } else {
        if (p.held > 0) tl.to(p, { held: 0, duration: 0.25 + 0.55 * p.held, ease: "power2.inOut" });
        if (stage === "peek") tl.to(p, { ...peeking(), glow: GLOW, duration: 0.34, ease: "power3.out" });
        else {
          const far = p.held > 0 || p.out > 2 * peeking().out;
          tl.to(p, { ...onShelf(), glow: 1, duration: far ? 0.45 : 0.16, ease: "power2.out" });
        }
      }
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) tl.progress(1);
      else tl.play();
    });
  }

  /** Print the cover and the pages; again once the typeface is here. Returns how to stop waiting. */
  setType(family: string) {
    let gone = false;
    const print = (name: string) => {
      this.family = name;
      this.rig.press.family = name;
      printCover(this.rig.stamp, this.book, family);
      this.draw();
    };
    print(family);
    const fonts = [`600 64px ${family}`, `500 33px ${family}`, `italic 500 33px ${family}`];
    if (!fonts.every((f) => document.fonts.check(f)))
      Promise.all(fonts.map((f) => document.fonts.load(f))).then(() => !gone && print(`${family} `), () => {});
    return () => {
      gone = true;
    };
  }

  /** New content. The next pages are printed while nothing moves, so a turn never waits for them. */
  setPages(pages: Printed[]) {
    this.pages = this.rig.press.pages = pages;
    if (this.stage !== "hands") return () => {};
    this.draw();
    const later = typeof requestIdleCallback === "function" ? { ask: (f: () => void) => requestIdleCallback(f), stop: (id: number) => cancelIdleCallback(id) } : { ask: (f: () => void) => window.setTimeout(f, 60), stop: (id: number) => window.clearTimeout(id) };
    const first = 2 * this.turner.state.turned;
    let k = 0;
    const next = () => {
      this.rig.warm(first + k, this.get().gl);
      if (++k < 5) id = later.ask(next);
    };
    let id = later.ask(next);
    return () => later.stop(id);
  }

  /** Which way the page under a point turns: the right one on, the left one back. */
  wayAt(point: THREE.Vector3): 1 | -1 {
    return this.group.worldToLocal(point.clone()).z + GUTTER > 0 ? -1 : 1;
  }

  /** A finger or the mouse goes down on a page: a click turns it, and pulling its edge carries it along. */
  press(point: THREE.Vector3, e: PointerEvent) {
    const { camera, gl, size } = this.get();
    const rect = gl.domElement.getBoundingClientRect();
    const single = this.single();
    const way = this.wayAt(point);
    const { w, h } = this.book;
    const edge = new THREE.Vector3(w / 2 - BOARD, h / 2, way * pageWidth(this.book) - GUTTER);
    const far = rect.left + ((this.group.localToWorld(edge).project(camera).x + 1) / 2) * size.width; // the edge across from this page
    const start = e.clientX;
    let pulled: "no" | "yes" | "refused" = "no";
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId || single) return;
      if (pulled === "no" && Math.abs(m.clientX - start) > DRAG) pulled = this.turner.grab(way) ? "yes" : "refused";
      const part = (m.clientX - start) / (far - start || 1);
      if (pulled === "yes") this.turner.drag(way > 0 ? part : 1 - part);
    };
    const up = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return;
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      const by = u.clientX - start;
      if (pulled === "yes") this.turner.drop();
      else if (u.type === "pointercancel" || pulled === "refused") return;
      else if (!single) this.turner.step(way);
      else if (Math.abs(by) > SWIPE) this.turner.step(by < 0 ? 1 : -1);
      else if (Math.abs(by) <= DRAG) this.turner.step(u.clientX > rect.left + rect.width / 2 ? 1 : -1);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  }

  dispose() {
    gsap.killTweensOf(this.pull);
    this.timeline?.kill();
    this.turner.dispose();
    this.rig.dispose();
  }
}
