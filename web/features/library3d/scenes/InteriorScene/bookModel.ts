import * as THREE from "three";

import hall from "../../data/interior.json" with { type: "json" };
import { BOARD, GUTTER } from "../OpenBookScene/leaf";
import type { Book } from "./books";

const ROUND = 0.0022; // how far the middle of a spine stands out over its edges
const HINGE = [GUTTER - 0.003, GUTTER + 0.003]; // the groove where the board bends, metres behind the spine
const LIFT = 0.0004; // lettering over the cloth
const STRIPS = 8; // across a rounded spine
export const LAMPLIGHT = [0.88, 0.82, 0.74]; // in the reader's hands
const SEAM = 0.0015; // the gap the bake leaves between neighbours

export type V3 = [number, number, number];
/** Light and colour together, linear. */
export type Tone = V3;
export const scale = (c: Tone, k: number) => c.map((v) => v * k) as Tone;
export const mix = (a: Tone, b: Tone, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Tone;
const luma = (c: Tone) => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2];
/** The way the bake keeps light on corners; see bakedMaterial. */
export const store = (v: number) => Math.sqrt(Math.min(1, Math.max(0, v) / hall.vertexMax));

export type Faces = { spine: Tone[]; top: Tone[]; left: Tone[] | null; right: Tone[] | null };
/** Between four corners, u along the first pair and v from the first pair to the second. */
export const across = (c: Tone[], u: number, v: number) => mix(mix(c[0], c[1], u), mix(c[2], c[3], u), v);

/** Quads with a tone on each corner: as it stands on the shelf, and as it is in the reader's hands. */
class Quads {
  position: number[] = [];
  normal: number[] = [];
  uv: number[] = [];
  shelf: number[] = [];
  hands: number[] = [];
  add(corners: V3[], normals: V3 | V3[], uv: [number, number][], shelf: Tone[], hands: Tone[]) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.position.push(...corners[i]);
      this.normal.push(...((Array.isArray(normals[0]) ? normals[i] : normals) as V3));
      this.uv.push(...uv[i]);
      this.shelf.push(...shelf[i].map(store));
      this.hands.push(...hands[i].map(store));
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    const set = (name: string, list: number[], size: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    set("position", this.position, 3);
    set("normal", this.normal, 3);
    set("uv", this.uv, 2);
    set("color", this.shelf, 3);
    return g;
  }
}

/** The baked books of one cabinet, all in one mesh, with the means to take any one of them out and put it back. */
export class BakedRow {
  /** the whole row, for the pointer: a book that is out can still be pointed at where it stood */
  readonly whole: THREE.BufferGeometry;
  /** the same row to draw, less the book that is out */
  readonly drawn: THREE.BufferGeometry;
  private all: ArrayLike<number>;
  private places: THREE.Vector3[];

  constructor(readonly mesh: THREE.Mesh) {
    this.whole = mesh.geometry;
    this.drawn = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(this.whole.attributes)) this.drawn.setAttribute(name, a);
    this.all = this.whole.index!.array.slice();
    this.drawn.setIndex(this.whole.index!.clone());
    this.drawn.boundingSphere = this.whole.boundingSphere;
    mesh.geometry = this.drawn;
    mesh.updateMatrix();
    const { position } = this.whole.attributes;
    this.places = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrix));
  }

  private tone(i: number): Tone {
    const c = this.whole.attributes.color;
    return [c.getX(i), c.getY(i), c.getZ(i)].map((v) => v * v * hall.vertexMax) as Tone;
  }

  /** Leave one book out of the picture, or none. */
  leaveOut(book: Book | null) {
    const index = this.drawn.index!;
    const has = book && this.corners(book);
    for (let i = 0; i < index.count; i += 3) {
      const gone = has && has(this.all[i]) && has(this.all[i + 1]) && has(this.all[i + 2]);
      for (const k of [0, 1, 2]) index.setX(i + k, gone ? this.all[i] : this.all[i + k]);
    }
    index.needsUpdate = true;
  }
  private corners({ x, y, w, h, d, front }: Book) {
    const e = SEAM / 2;
    return (i: number) => {
      const p = this.places[i];
      return Math.abs(p.x - x) < w / 2 + e && p.y > y - e && p.y < y + h + e && p.z < front + e && p.z > front - d - e;
    };
  }

  /** The light the bake left on one book, face by face, on the corners [foot, top] x [first, second]. The spine and the
      top run from left to right, and the sides, where they stood free enough to be baked, from the spine to the back. */
  faces(book: Book): Faces {
    const has = this.corners(book);
    const { normal } = this.whole.attributes;
    const found: Record<keyof Faces, Tone[]> = { spine: [], top: [], left: [], right: [] };
    for (let i = 0; i < this.places.length; i++) {
      if (!has(i)) continue;
      const p = this.places[i];
      const [right, high, deep] = [p.x > book.x, p.y > book.y + book.h / 2, p.z < book.front - book.d / 2];
      if (normal.getZ(i) > 0.9) found.spine[+right + 2 * +high] = this.tone(i);
      else if (normal.getY(i) > 0.9) found.top[+right + 2 * +deep] = this.tone(i);
      else if (Math.abs(normal.getX(i)) > 0.9) found[normal.getX(i) > 0 ? "right" : "left"][+deep + 2 * +high] = this.tone(i);
    }
    const whole = (list: Tone[]) => ([0, 1, 2, 3].every((k) => list[k]) ? list : null);
    const spine = whole(found.spine) ?? Array<Tone>(4).fill([0.2, 0.18, 0.16]);
    return { spine, top: whole(found.top) ?? spine, left: whole(found.left), right: whole(found.right) };
  }

  /** The sides of the two neighbours, which the bake left away because the book hid them. */
  slot(book: Book) {
    const q = new Quads();
    const back = book.front - book.d;
    for (const side of [-1, 1]) {
      const edge = book.x + side * (book.w / 2 + SEAM);
      let [top, front] = [0, -Infinity];
      let tone: Tone | null = null;
      for (let i = 0; i < this.places.length; i++) {
        if (this.whole.attributes.normal.getZ(i) < 0.9) continue;
        const p = this.places[i];
        if (Math.abs(p.x - edge) > SEAM * 0.6 || p.y < book.y - SEAM || p.y > book.y + 0.5) continue;
        if (p.y > top) [top, front, tone] = [p.y, p.z, this.tone(i)];
      }
      if (!tone) continue; // nothing stood close, so its side was baked
      const [near, far] = [scale(tone, 0.5), scale(tone, 0.06)];
      const x = edge - side * 0.0003;
      const corners: V3[] = [[x, book.y, front], [x, book.y, back], [x, top, back], [x, top, front]];
      const tones = [near, far, far, near];
      if (side > 0) q.add([...corners].reverse(), [-1, 0, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], [...tones].reverse(), tones);
      else q.add(corners, [1, 0, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], tones, tones);
    }
    return q.build();
  }
}

/** How far the rounded spine stands back from its middle, u from -1 to 1 across it. */
const curve = (u: number) => -ROUND * u * u;

/** How far the front edge of the spine sinks when the cover lies open over it. */
export const SPINE_SINKS = 2 * BOARD + ROUND + 0.001;

/** Something with a tone for the shelf and one for the hands on every corner. */
export type Part = { geometry: THREE.BufferGeometry; shelf: number[]; hands: number[] };
const part = (q: Quads): Part => ({ geometry: q.build(), shelf: q.shelf, hands: q.hands });

/** The case of a hardcover: a rounded spine and two boards that bend at a groove beside it. Its origin is the foot of the
    spine, its spine faces z and its front cover x, as on the shelf. The pages are OpenBookScene/pageBlock.ts. */
export function bindBook({ w, h, d }: Book, { spine, top, left, right }: Faces) {
  const [cloth, front, back, inside] = [new Quads(), new Quads(), new Quads(), new Quads()];
  const own = scale(spine.reduce((a, b) => a.map((v, i) => v + b[i]) as Tone), 0.25);
  // In the hands the lamps of the room fall on it; a black book still needs an edge to be seen by.
  const lit = mix(scale(own, Math.min(2.2, Math.max(1.1, 0.24 / Math.max(0.02, luma(own))))), scale(LAMPLIGHT as Tone, 0.05), 0.12);
  const onSpine = (u: number, v: number) => across(spine, u, v);
  const hand = (v: number, k = 1) => scale(lit, k * (0.82 + 0.3 * v));

  // the spine, and the cloth turned in over its head and foot
  for (let i = 0; i < STRIPS; i++) {
    const [a, b] = [i / STRIPS, (i + 1) / STRIPS];
    const [ua, ub] = [2 * a - 1, 2 * b - 1];
    const lean = (u: number): V3 => new THREE.Vector3((4 * ROUND * u) / w, 0, 1).normalize().toArray();
    const [xa, xb, za, zb] = [(ua * w) / 2, (ub * w) / 2, curve(ua), curve(ub)];
    const shade = (u: number) => 0.92 - 0.34 * u * u; // it curves away from the light
    cloth.add(
      [[xa, 0, za], [xb, 0, zb], [xb, h, zb], [xa, h, za]],
      [lean(ua), lean(ub), lean(ub), lean(ua)],
      [[xa, 0], [xb, 0], [xb, h], [xa, h]],
      [onSpine(a, 0), onSpine(b, 0), onSpine(b, 1), onSpine(a, 1)],
      [hand(0, shade(ua)), hand(0, shade(ub)), hand(1, shade(ub)), hand(1, shade(ua))],
    );
    const inner = -HINGE[0];
    for (const head of [false, true]) {
      const y = head ? h : 0;
      const corners: V3[] = head ? [[xa, y, za], [xb, y, zb], [xb, y, inner], [xa, y, inner]] : [[xa, y, inner], [xb, y, inner], [xb, y, zb], [xa, y, za]];
      const [s, t] = [head ? across(top, (a + b) / 2, 0) : scale(onSpine((a + b) / 2, 0), 0.3), hand(+head, head ? 1.15 : 0.35)];
      cloth.add(corners, [0, head ? 1 : -1, 0], corners.map((c) => [c[0], c[2]]), [s, s, s, s], [t, t, t, t]);
    }
  }

  // the boards: half of the groove stays with the spine, the rest bends with the board
  for (const side of [-1, 1]) {
    const board = side < 0 ? back : front;
    const x = (side * w) / 2;
    const baked = side < 0 ? left : right;
    // Where a neighbour hid the side, the bake left it out: light only reached it from the front.
    const onSide = (z: number, v: number) => (baked ? across(baked, -z / d, v) : scale(onSpine(side < 0 ? 0 : 1, v), 0.62 * Math.exp(z / 0.16)));
    const face = (to: Quads, z0: number, z1: number, dip0: number, dip1: number, k0: number, k1: number) => {
      const corners: V3[] = [[x - side * dip0, 0, z0], [x - side * dip1, 0, z1], [x - side * dip1, h, z1], [x - side * dip0, h, z0]];
      const n = new THREE.Vector3(side * Math.abs(z1 - z0), 0, dip0 - dip1).normalize().toArray() as V3;
      const shelf = [scale(onSide(z0, 0), k0), scale(onSide(z1, 0), k1), scale(onSide(z1, 1), k1), scale(onSide(z0, 1), k0)];
      const hands = [hand(0, k0), hand(0, k1 * 0.94), hand(1, k1 * 1.06), hand(1, k0)];
      const uv = corners.map((c): [number, number] => [c[2], c[1]]);
      if (side > 0) to.add(corners, n, uv, shelf, hands);
      else to.add([...corners].reverse(), n, [...uv].reverse(), [...shelf].reverse(), [...hands].reverse());
    };
    face(cloth, curve(1), -HINGE[0], 0, 0.0002, 0.9, 0.9);
    face(cloth, -HINGE[0], -GUTTER, 0.0002, BOARD, 0.8, 0.45);
    face(board, -GUTTER, -HINGE[1], BOARD, 0, 0.45, 1);
    face(board, -HINGE[1], -d, 0, 0, 1, 1);
    const [lo, hi] = side > 0 ? [x - BOARD, x] : [x, x + BOARD];
    const rim = (to: Quads, corners: V3[], n: V3, k: number) => {
      const s = corners.map((c) => (n[1] > 0 ? across(top, c[0] / w + 0.5, -c[2] / d) : scale(onSide(c[2], c[1] / h), k)));
      to.add(corners, n, corners.map((c) => [c[0] + c[2], c[1]]), s, corners.map((c) => hand(c[1] / h, k)));
    };
    const edges = (to: Quads, z0: number, z1: number) => {
      rim(to, [[lo, h, z0], [hi, h, z0], [hi, h, z1], [lo, h, z1]], [0, 1, 0], 1.25);
      rim(to, [[lo, 0, z1], [hi, 0, z1], [hi, 0, z0], [lo, 0, z0]], [0, -1, 0], 0.4);
    };
    edges(cloth, -HINGE[0], -GUTTER);
    edges(board, -HINGE[1], -d);
    rim(board, [[hi, 0, -d], [lo, 0, -d], [lo, h, -d], [hi, h, -d]], [0, 0, -1], 0.8);
    // the cloth turned in round the inside of the board, and the endpaper pasted over it
    const lining = (to: Quads, at: number, y0: number, y1: number, z0: number, z1: number, tone: Tone) => {
      const corners: V3[] = [[at, y0, z1], [at, y0, z0], [at, y1, z0], [at, y1, z1]];
      const order = side > 0 ? corners : [...corners].reverse();
      to.add(order, [-side, 0, 0], order.map((c) => [c[2], c[1]]), order.map(() => scale(tone, 0.05)), order.map(() => tone));
    };
    lining(board, x - side * BOARD, 0, h, -GUTTER - 0.004, -d, scale(lit, 0.85));
    if (side > 0) lining(inside, x - BOARD - 0.0002, 0.004, h - 0.004, -GUTTER - 0.0045, -d + 0.005, [0.86, 0.62, 0.27]);
  }

  return { spine: part(cloth), front: part(front), back: part(back), endpaper: part(inside) };
}

/** Light a book between shelf (0) and hands (1), and brighten it while it is pointed at. */
export function light({ geometry, shelf, hands }: Part, held: number, glow: number) {
  const color = geometry.attributes.color as THREE.BufferAttribute;
  const k = Math.sqrt(glow); // the corners keep the root of their light
  for (let i = 0; i < shelf.length; i++) color.array[i] = (shelf[i] + (hands[i] - shelf[i]) * held) * k;
  color.needsUpdate = true;
}

/** The strip that carries the printed title, following the spine's curve. `cell` is its place on the sheet SpineTitles painted. */
export function titleStrip({ w, h }: Book, cell: { u: number; v: number; du: number; dv: number }) {
  const g = new THREE.PlaneGeometry(w, h, STRIPS, 1).translate(0, h / 2, 0);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const across = position.getX(i) / w + 0.5;
    position.setZ(i, curve(2 * across - 1) + LIFT * 2);
    uv.setXY(i, cell.u + (1 - position.getY(i) / h) * cell.du, cell.v - (1 - across) * cell.dv);
  }
  return g;
}

/** The face of the front cover, for its lettering. */
export function coverFace({ w, h, d }: Book) {
  const wide = d - HINGE[1];
  return new THREE.PlaneGeometry(wide, h).rotateY(Math.PI / 2).translate(w / 2 + LIFT, h / 2, -HINGE[1] - wide / 2);
}

const COVER_PX = 2600; // pixels to a metre: sharp when the book fills half a dense screen

export function coverSheet({ h, d }: Book) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((d - HINGE[1]) * COVER_PX);
  canvas.height = Math.round(h * COVER_PX);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

export function printCover(texture: THREE.CanvasTexture<HTMLCanvasElement>, book: Book, family: string) {
  const { width, height } = texture.image;
  const c = texture.image.getContext("2d");
  if (!c) return;
  c.clearRect(0, 0, width, height);
  stampCover(c, width, height, book, family);
  texture.needsUpdate = true;
}

/** Title and author stamped on the cloth, in the ink of the spine, inside a ruled frame. */
export function stampCover(c: CanvasRenderingContext2D, W: number, H: number, { id, title, author, dark }: Book, family: string) {
  c.fillStyle = c.strokeStyle = dark ? "#1c130c" : "#f6e2b0";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const frame = (inset: number, line: number) => {
    c.lineWidth = line;
    c.strokeRect(W * inset, W * inset, W * (1 - 2 * inset), H - 2 * W * inset);
  };
  const kind = id % 3; // three bindings, so neighbours differ
  const line = W / 500; // drawn for a cover 500 pixels wide
  frame(0.07, 5 * line);
  if (kind !== 1) frame(0.092, 2 * line);

  // the largest size at which the words fit their part of the cover
  const words = title.split(" ");
  let size = W * 0.15;
  let lines: string[];
  do {
    c.font = `600 ${size}px ${family}`;
    lines = [""];
    for (const word of words) {
      const next = `${lines.at(-1)} ${word}`.trim();
      if (!lines.at(-1) || c.measureText(next).width <= W * 0.72) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    size *= 0.94;
  } while (size > W * 0.024 && (lines.length * size * 1.25 > H * 0.36 || lines.some((l) => c.measureText(l).width > W * 0.72)));
  const top = H * (kind === 1 ? 0.3 : 0.34);
  lines.forEach((text, i) => c.fillText(text, W / 2, top + (i - (lines.length - 1) / 2) * size * 1.3));

  const under = top + (lines.length / 2) * size * 1.3 + W * 0.075;
  c.fillRect(W * 0.41, under, W * 0.18, 3 * line);
  if (kind === 2) c.fillRect(W * 0.44, under + 9 * line, W * 0.12, 2 * line);
  if (kind === 1) for (const y of [0.13, 0.87]) c.fillRect(W * 0.12, H * y, W * 0.76, 3 * line);
  size = W * 0.075;
  c.font = `500 ${size}px ${family}`;
  c.fillText(author, W / 2, H * 0.8, W * 0.72);
}

/** A small tile drawn in the page: `shade` gives each pixel its grey. */
function tile(size: number, metres: number, shade: (x: number, y: number, r: () => number) => number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  if (c) {
    let seed = 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const image = c.createImageData(size, size);
    for (let i = 0; i < size * size; i++) image.data.set([...Array(3).fill(255 * shade(i % size, Math.floor(i / size), r)), 255], i * 4);
    c.putImageData(image, 0, 0);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.setScalar(1 / metres);
  t.anisotropy = 8;
  return t;
}

/** Woven book cloth, and the edges of a few hundred pages. Mean 1 is given back by the materials' colour. */
export const clothTile = () => tile(256, 0.05, (x, y, r) => 0.93 + 0.05 * Math.sin((x * Math.PI) / 2) * Math.sin((y * Math.PI) / 2) + 0.06 * (r() - 0.5));
export function paperTile() {
  const leaves: number[] = [];
  return tile(256, 0.03, (x, _y, r) => 0.88 + 0.1 * ((leaves[x] ??= r()) - 0.5) * 2 + 0.03 * (r() - 0.5));
}
