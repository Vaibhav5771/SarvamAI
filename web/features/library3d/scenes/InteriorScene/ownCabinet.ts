import * as THREE from "three";

import { MINE } from "../../data/cabinets";
import hall from "../../data/interior.json" with { type: "json" };
import { LAMPLIGHT, scale, store, type Tone, type V3 } from "./bookModel";
import { BASE, type Book } from "./books";
import { clothOf, STEP } from "./ownBooks";

/** The reader's own cabinet. Its frame, shelves and strips of light are those the bake made for Biography, which is as wide and as
    high; its back and its books are made here, as they change with what the reader brings. */

const FRAME = "biography";
const PAPER: Tone = [0.62, 0.54, 0.4];
const BACK_Z = 0.03 - hall.cabinet.depth / 2;
const LIP = 0.028; // a shelf's thickness

/** Light on a corner, `strength` as in the bake: about 0.6 is a spine under its strip of light. */
const tone = (strength: number): Tone => scale(LAMPLIGHT.map((c) => c / LAMPLIGHT[0]) as Tone, strength);
const times = (a: Tone, b: Tone) => a.map((v, i) => v * b[i]) as Tone;

class Corners {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private index: number[] = [];
  quad(corners: V3[], normal: V3, tones: Tone[]) {
    const at = this.position.length / 3;
    corners.forEach((c, i) => {
      this.position.push(...c);
      this.normal.push(...normal);
      this.color.push(...tones[i].map(store));
    });
    this.index.push(...[0, 1, 2, 0, 2, 3].map((k) => at + k));
  }
  mesh(name: string, material: string) {
    const g = new THREE.BufferGeometry();
    for (const [key, list] of [["position", this.position], ["normal", this.normal], ["color", this.color]] as const) g.setAttribute(key, new THREE.Float32BufferAttribute(list, 3));
    g.setIndex(this.index);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: material })); // `dress` puts the real look on by this name
    m.name = name;
    return m;
  }
}

/** The painted back: brightest under each strip of light, dimmer towards the shelf below and the sides. */
function back() {
  const c = new Corners();
  const half = MINE.width / 2 - hall.cabinet.post;
  const across = [-1, -0.93, -0.5, -0.06, 0, 0.06, 0.5, 0.93, 1];
  const up = [[0, 0.3], [0.35, 0.42], [0.75, 0.6], [1, 0.8]];
  const side = (u: number) => 1 - 0.4 * Math.max(0, 1 - Math.min(1 - Math.abs(u), Math.abs(u)) / 0.07);
  for (let i = 0; i < MINE.shelves; i++) {
    const y = (v: number) => BASE + i * STEP + v * (STEP - LIP);
    for (let a = 1; a < across.length; a++)
      for (let b = 1; b < up.length; b++) {
        const at = ([[a - 1, b - 1], [a, b - 1], [a, b], [a - 1, b]] as const).map(([u, v]) => ({ u: across[u], v: up[v][0], l: up[v][1] }));
        c.quad(at.map(({ u, v }) => [u * half, y(v), BACK_Z]), [0, 0, 1], at.map(({ u, l }) => tone(l * side(u))));
      }
  }
  return c.mesh(`${MINE.id}-back`, "accent");
}

/** The inside of its two sides, over the bake's, which keep the shadows of Biography's books. */
function sides() {
  const c = new Corners();
  const [near, far] = [hall.cabinet.depth / 2 - 0.012, BACK_Z];
  const half = MINE.width / 2 - hall.cabinet.post - 0.001;
  for (let i = 0; i < MINE.shelves; i++) {
    const [y0, y1] = [BASE + i * STEP, BASE + (i + 1) * STEP - LIP];
    const [foot, head] = [[tone(0.5), tone(0.26)], [tone(0.85), tone(0.42)]];
    c.quad([[-half, y0, near], [-half, y0, far], [-half, y1, far], [-half, y1, near]], [1, 0, 0], [foot[0], foot[1], head[1], head[0]]);
    c.quad([[half, y0, far], [half, y0, near], [half, y1, near], [half, y1, far]], [-1, 0, 0], [foot[1], foot[0], head[0], head[1]]);
  }
  return c.mesh(`${MINE.id}-sides`, "white");
}

/** The books in one mesh, in the bake's own form: light and colour together on the corners. So everything that takes a
    baked book from its row, titles it or opens it works on these too. */
function row(books: Book[]) {
  const c = new Corners();
  for (const { x, y, w, h, d, front, own } of books) {
    const cloth = new THREE.Color(clothOf(own!.book_id, own!.genre)).toArray() as Tone;
    const [x0, x1, y1, z] = [x - w / 2, x + w / 2, y + h, front - d];
    const on = (l: number, of = cloth) => times(tone(l), of);
    const [foot, head] = [on(0.5), on(0.72)];
    c.quad([[x0, y, front], [x1, y, front], [x1, y1, front], [x0, y1, front]], [0, 0, 1], [foot, foot, head, head]);
    const [near, far] = [on(0.8, PAPER), on(0.3, PAPER)];
    c.quad([[x0, y1, front], [x1, y1, front], [x1, y1, z], [x0, y1, z]], [0, 1, 0], [near, near, far, far]);
    const [low, high, deep] = [on(0.3), on(0.5), on(0.1)];
    c.quad([[x0, y, z], [x0, y, front], [x0, y1, front], [x0, y1, z]], [-1, 0, 0], [deep, low, high, deep]);
    c.quad([[x1, y, front], [x1, y, z], [x1, y1, z], [x1, y1, front]], [1, 0, 0], [low, deep, deep, high]);
  }
  return c.mesh(`${MINE.id}-books`, "books");
}

export function ownCabinet(nodes: Record<string, THREE.Object3D>, books: Book[]) {
  const model = nodes[FRAME].clone(true);
  const gone: THREE.Object3D[] = [];
  model.traverse((o) => {
    if (o.name.startsWith(`${FRAME}-books`) || (o instanceof THREE.Mesh && (o.material as THREE.Material).name === "accent")) gone.push(o);
  });
  gone.forEach((o) => o.removeFromParent());
  model.name = MINE.id;
  model.add(back(), sides());
  if (books.length) model.add(row(books));
  return model;
}
