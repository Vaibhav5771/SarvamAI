import * as THREE from "three";

import { across as between, type Faces, light, type Part, scale, store, type Tone, type V3 } from "../InteriorScene/bookModel";
import type { Book } from "../InteriorScene/books";
import { along, BOARD, GUTTER, heightOver, lying, type Point, ROWS, SEGMENTS, type Side, smooth, swellAt, turning } from "./leaf";

const INSET = 0.0035; // the boards stand out past the pages by this much
const THIN = 0.0002; // between the two faces of a leaf
const PAGE_LIGHT: Tone = [1.55, 1.51, 1.42]; // reading light on the paper
const CUT: Tone = [1.02, 0.91, 0.68]; // the same light on their cut edges
const SUN = [0.42, 0.91]; // where it comes from: over the reader's left shoulder

export type BookState = { /** 0 shut, 1 flat open */ cover: number; /** leaves at rest on the left */ turned: number; /** the one on its way, 0 right to 1 left */ leaf: number | null };

/** A sheet of paper as a grid that can be bent every frame. `verso` faces the reader when it lies on the left. */
class Grid {
  readonly geometry = new THREE.BufferGeometry();
  private position: THREE.BufferAttribute;
  private color: THREE.BufferAttribute;

  constructor(width: number, verso: boolean) {
    const n = (SEGMENTS + 1) * (ROWS + 1);
    const uv: number[] = [];
    const index: number[] = [];
    along(width).forEach((s, i) => {
      for (let j = 0; j <= ROWS; j++) {
        uv.push(verso ? 1 - s / width : s / width, j / ROWS);
        if (i === SEGMENTS || j === ROWS) continue;
        const [a, b, c, d] = [i * (ROWS + 1) + j, (i + 1) * (ROWS + 1) + j, (i + 1) * (ROWS + 1) + j + 1, i * (ROWS + 1) + j + 1];
        index.push(...(verso ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
      }
    });
    this.position = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.color = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.geometry.setAttribute("position", this.position).setAttribute("color", this.color).setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)).setIndex(index);
  }

  /** `rows` are the curves at each height, `lift` moves the face off the middle of the paper. */
  bend(rows: Point[][], y0: number, y1: number, x0: number, lift: number, tone: (p: Point, i: number) => number) {
    let k = 0;
    for (let i = 0; i <= SEGMENTS; i++)
      for (let j = 0; j <= ROWS; j++, k++) {
        const p = rows[rows.length === 1 ? 0 : j][i];
        this.position.setXYZ(k, x0 + p.up + Math.cos(p.angle) * lift, y0 + (j / ROWS) * (y1 - y0), -GUTTER + p.across + Math.sin(p.angle) * lift);
        const t = tone(p, i);
        this.color.setXYZ(k, PAGE_LIGHT[0] * t, PAGE_LIGHT[1] * t, PAGE_LIGHT[2] * t);
      }
    this.position.needsUpdate = this.color.needsUpdate = true;
  }
}

/** The cut edges of a stack of pages: head, foot and fore-edge, from the board under it up to its top page. */
class Edges implements Part {
  readonly geometry = new THREE.BufferGeometry();
  shelf: number[] = [];
  hands: number[] = [];
  private position: THREE.BufferAttribute;

  constructor(private side: Side, book: Book, private y0: number, private y1: number, width: number, x: number, base: number, top: Tone[]) {
    const { w, d } = book;
    const [normal, uv, index]: number[][] = [[], [], []];
    const vertex = (n: V3, u: number, v: number, z: number, at: number, k: number, kept: number) => {
      normal.push(...n);
      uv.push(u, v);
      this.shelf.push(...scale(between(top, at / w + 0.5, -z / d), kept).map(store));
      this.hands.push(...scale(CUT, k).map(store));
      return normal.length / 3 - 1;
    };
    const way = side === "right" ? -1 : 1;
    const strip = (n: V3, k: number, kept: number, turned: boolean) =>
      along(width).forEach((s, i) => {
        const z = -GUTTER + way * s;
        const a = vertex(n, base, z, z, base, k * 0.8, kept);
        vertex(n, x, z, z, x, k, kept);
        if (i) index.push(...(turned ? [a - 2, a - 1, a + 1, a - 2, a + 1, a] : [a - 2, a + 1, a - 1, a - 2, a, a + 1]));
      });
    strip([0, 1, 0], 0.75, 1, side === "left");
    strip([0, -1, 0], 0.15, 0.15, side === "right");
    const z = -GUTTER + way * width;
    const n: V3 = [0, 0, way];
    const a = vertex(n, base, y0, z, base, 0.5, 0.6);
    vertex(n, x, y0, z, x, 0.6, 0.6);
    vertex(n, base, y1, z, base, 0.55, 0.6);
    vertex(n, x, y1, z, x, 0.66, 0.6);
    index.push(...(side === "left" ? [a, a + 1, a + 3, a, a + 3, a + 2] : [a, a + 3, a + 1, a, a + 2, a + 3]));
    this.base = base;
    this.x0 = x;
    this.position = new THREE.BufferAttribute(new Float32Array(normal.length), 3);
    const set = (name: string, list: number[], size: number) => this.geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    this.geometry.setAttribute("position", this.position);
    set("normal", normal, 3);
    set("uv", uv, 2);
    set("color", this.shelf, 3);
    this.geometry.setIndex(index);
  }
  private base: number;
  private x0: number;

  /** `aside` is how far the foot of the stack has slid away from the gutter. */
  under(curve: Point[], aside = 0) {
    let k = 0;
    for (const y of [this.y1, this.y0])
      for (const p of curve) {
        this.position.setXYZ(k++, this.base, y, -GUTTER + p.across - aside);
        this.position.setXYZ(k++, Math.max(this.base, this.x0 + p.up), y, -GUTTER + p.across);
      }
    const end = curve[SEGMENTS];
    for (const y of [this.y0, this.y1]) {
      this.position.setXYZ(k++, this.base, y, -GUTTER + end.across - aside);
      this.position.setXYZ(k++, Math.max(this.base, this.x0 + end.up), y, -GUTTER + end.across);
    }
    this.position.needsUpdate = true;
  }
}

/** All the paper in a book: the two stacks, the page on top of each, and one leaf that can turn between them. */
export class PageBlock {
  readonly right: Grid;
  readonly left: Grid;
  readonly recto: Grid;
  readonly verso: Grid;
  readonly rightEdges: Edges;
  readonly leftEdges: Edges;
  private x0: number;

  constructor(private book: Book, private width: number, top: Faces["top"]) {
    const [y0, y1] = [INSET, book.h - INSET];
    this.y0 = y0;
    this.y1 = y1;
    this.x0 = book.w / 2 - BOARD - 0.0003;
    this.right = new Grid(width, false);
    this.left = new Grid(width, true);
    this.recto = new Grid(width, false);
    this.verso = new Grid(width, true);
    this.rightEdges = new Edges("right", book, y0, y1, width, this.x0, -book.w / 2 + BOARD, top);
    this.leftEdges = new Edges("left", book, y0, y1, width, this.x0, this.x0 + 0.0004, top);
  }
  private y0: number;
  private y1: number;

  /** An open book leans: the back cover and the lower pages slide out past the upper ones, and show their edges. */
  splay(cover: number) {
    return smooth(cover, 0.5, 1) * Math.min(0.034, 0.66 * this.book.w);
  }

  /** Bend everything to where the book is. */
  set({ cover, turned, leaf }: BookState) {
    const lie = { swell: swellAt(cover), turned };
    const { width, x0, y0, y1 } = this;
    const rows = leaf === null ? null : Array.from({ length: ROWS + 1 }, (_, j) => turning(leaf, j / ROWS, width, lie));
    const middle = rows?.[ROWS >> 1] ?? null;

    // Light falls off into the gutter, and with the paper's slope; a leaf over a page takes some of it away.
    const slant = (angle: number) => 0.52 + 0.53 * Math.max(0, Math.sin(angle) * SUN[0] + Math.cos(angle) * SUN[1]);
    const gutter = (i: number) => 1 - 0.5 * Math.exp(-along(width)[i] / 0.007) - 0.16 * Math.exp(-along(width)[i] / 0.035);
    const shade = (at: number, up: number) => {
      if (!middle) return 1;
      let dark = 0;
      for (const spread of [-0.02, -0.01, 0, 0.01, 0.02]) {
        const over = heightOver(middle, at + spread);
        if (over !== null) dark += Math.exp(-Math.max(0, over - up) / 0.07) / 5;
      }
      return 1 - 0.42 * dark;
    };
    const covered = 0.25 + 0.75 * Math.min(1, cover * 1.3); // the cover still stands between the lamps and the page
    const page = (side: Side) => (p: Point, i: number) => slant(side === "left" ? p.angle - Math.PI : p.angle) * gutter(i) * shade(p.across, p.up) * covered;

    const right = lying("right", width, lie);
    this.right.bend([right], y0, y1, x0, 0, page("right"));
    this.rightEdges.under(right, this.splay(cover));
    const left = lying("left", width, lie);
    this.left.bend([left], y0, y1, x0, 0, page("left"));
    this.leftEdges.under(left);
    if (!rows) return;
    this.recto.bend(rows, y0, y1, x0, THIN + 0.0001, (p, i) => slant(p.angle) * gutter(i) * covered);
    // from behind, light comes through the paper as well
    this.verso.bend(rows, y0, y1, x0, 0.0001, (p, i) => Math.max(slant(p.angle - Math.PI), 0.62) * gutter(i) * covered);
  }

  lightEdges(held: number, glow: number) {
    light(this.rightEdges, held, glow);
    light(this.leftEdges, held, glow);
  }

  dispose() {
    for (const p of [this.right, this.left, this.recto, this.verso, this.rightEdges, this.leftEdges]) p.geometry.dispose();
  }
}
