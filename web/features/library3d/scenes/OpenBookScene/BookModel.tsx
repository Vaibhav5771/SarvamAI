"use client";

import * as THREE from "three";

import { bindBook, type BakedRow, coverFace, coverSheet, light, SPINE_SINKS, titleStrip } from "../InteriorScene/bookModel";
import type { Book } from "../InteriorScene/books";
import type { bookLooks } from "../InteriorScene/looks";
import { pageWidth } from "../InteriorScene/pull";
import { cellOf } from "../InteriorScene/SpineTitles";
import { pageSize } from "./bookPages";
import { BOARD, GUTTER, smooth } from "./leaf";
import { type BookState, PageBlock } from "./pageBlock";
import { Press } from "./press";


const printed = () => new THREE.MeshBasicMaterial({ vertexColors: true });

/** Everything one hardcover is made of, and how it moves. No React here: the parts below only put it in the picture. */
export class BookRig {
  readonly spine = new THREE.Group();
  readonly cover = new THREE.Group();
  readonly back = new THREE.Group();
  readonly case;
  readonly block: PageBlock;
  readonly press: Press;
  readonly title: THREE.BufferGeometry;
  readonly face: THREE.BufferGeometry;
  readonly stamp: THREE.CanvasTexture<HTMLCanvasElement>;
  readonly pages = { right: printed(), left: printed(), recto: printed(), verso: printed() };
  readonly sheets = { right: new THREE.Mesh(), left: new THREE.Mesh(), recto: new THREE.Mesh(), verso: new THREE.Mesh() };
  readonly leftEdges = new THREE.Mesh();
  private shown = "";

  /** `row` knows the light the book stands in. */
  constructor(readonly book: Book, row: Pick<BakedRow, "faces">, count: number) {
    const faces = row.faces(book);
    const width = pageWidth(book);
    this.case = bindBook(book, faces);
    this.block = new PageBlock(book, width, faces.top);
    this.press = new Press(book, pageSize(book, width).width, clothColour(this.case.front.hands));
    this.title = titleStrip(book, cellOf(book.id, count));
    this.face = coverFace(book).translate(-book.w / 2 + BOARD, 0, GUTTER);
    this.stamp = coverSheet(book);
    for (const part of [this.case.front, this.case.endpaper]) part.geometry.translate(-book.w / 2 + BOARD, 0, GUTTER);
    this.cover.position.set(book.w / 2 - BOARD, 0, -GUTTER); // the hinge, not the middle of the board
    for (const k of ["right", "left", "recto", "verso"] as const) {
      this.sheets[k].geometry = this.block[k].geometry;
      this.sheets[k].material = this.pages[k];
      this.sheets[k].frustumCulled = false; // they bend out of the box they started in
    }
    this.leftEdges.geometry = this.block.leftEdges.geometry;
    this.leftEdges.frustumCulled = false;
    this.pose({ cover: 0, turned: 0, leaf: null, last: 0 });
  }

  /** Put every part where the state says, with the right print on every page. */
  pose({ cover, turned, leaf, last }: BookState & { last: number }) {
    const now = `${cover} ${turned} ${leaf}`;
    if (now !== this.shown) {
      this.shown = now;
      this.cover.rotation.y = -Math.PI * cover;
      // Open, the front edge of the spine sinks under the cover that lies over it.
      const k = 1 - (smooth(cover, 0, 0.45) * SPINE_SINKS) / this.book.w;
      this.spine.scale.x = k;
      this.spine.position.x = (-this.book.w / 2) * (1 - k);
      this.back.position.z = -this.block.splay(cover);
      this.block.set({ cover, turned, leaf });
    }
    const { right, left, recto, verso } = this.sheets;
    const open = cover > 0;
    right.visible = open;
    left.visible = this.leftEdges.visible = open && turned > 0;
    recto.visible = verso.visible = leaf !== null;
    if (!open) return;
    const print = (k: keyof typeof this.pages, no: number) => {
      const map = this.press.sheet(no);
      if (this.pages[k].map === map) return;
      if (!this.pages[k].map) this.pages[k].needsUpdate = true;
      this.pages[k].map = map;
    };
    // Leaves going over as one, up to `last`, show the first page of them in front and the last one behind.
    const bundle = last > 0;
    print("right", bundle ? 2 * last : 2 * (leaf === null ? turned : turned + 1));
    if (turned > 0) print("left", 2 * turned - 1);
    if (leaf === null) return;
    print("recto", 2 * turned);
    print("verso", bundle ? 2 * last - 1 : 2 * turned + 1);
  }

  /** Print a page before it is needed, and send it to the graphics card. */
  warm(no: number, gl: THREE.WebGLRenderer) {
    gl.initTexture(this.press.sheet(no));
  }

  /** The lamps on it: 0 on the shelf to 1 in the hands, brighter while pointed at. The cover turns its back to them as it opens. */
  light(held: number, glow: number, cover: number) {
    const turn = Math.sin(Math.PI * cover);
    light(this.case.spine, held, glow);
    light(this.case.back, held, glow);
    light(this.case.front, held, glow * (1 - 0.45 * smooth(cover, 0, 0.5)));
    light(this.case.endpaper, held, 0.35 + 0.65 * smooth(cover, 0.1, 0.9) - 0.1 * turn);
    this.block.lightEdges(held, glow);
  }

  dispose() {
    for (const { geometry } of Object.values(this.case)) geometry.dispose();
    for (const m of Object.values(this.pages)) m.dispose();
    for (const x of [this.block, this.press, this.title, this.face, this.stamp]) x.dispose();
  }
}

/** The cloth as a flat colour, for its small picture on the page. */
function clothColour(tones: number[]) {
  const c = [0, 1, 2].map((k) => tones.reduce((sum, v, i) => (i % 3 === k ? sum + v * v : sum), 0) / (tones.length / 3));
  const most = Math.max(...c);
  return `#${new THREE.Color(...(c.map((v) => (v / most) * Math.min(0.62, 0.06 + most * 5 * 0.55)) as [number, number, number])).getHexString()}`;
}

type PartProps = { rig: BookRig; looks: ReturnType<typeof bookLooks> };

export function BookSpine({ rig, looks }: PartProps) {
  return (
    <primitive object={rig.spine}>
      <mesh geometry={rig.case.spine.geometry} material={looks.cloth} />
      {/* over its cloth, under the glass of the doors */}
      <mesh geometry={rig.title} material={looks.spine} renderOrder={1.2} />
    </primitive>
  );
}

/** The front one turns on its hinge beside the spine; the back one carries the pages. */
export function BookCover({ rig, looks, side }: PartProps & { side: "front" | "back" }) {
  if (side === "back")
    return (
      <primitive object={rig.back}>
        <mesh geometry={rig.case.back.geometry} material={looks.cloth} />
      </primitive>
    );
  return (
    <primitive object={rig.cover}>
      <mesh geometry={rig.case.front.geometry} material={looks.cloth} />
      <mesh geometry={rig.case.endpaper.geometry} material={looks.cloth} />
      <mesh geometry={rig.face} material={looks.cover} renderOrder={1.2} />
    </primitive>
  );
}

export function BookPages({ rig, looks }: PartProps) {
  return (
    <>
      <mesh geometry={rig.block.rightEdges.geometry} material={looks.paper} frustumCulled={false} />
      <primitive object={rig.leftEdges} material={looks.paper} />
      {Object.values(rig.sheets).map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}

export function BookModel(props: PartProps) {
  return (
    <>
      <BookSpine {...props} />
      <BookCover {...props} side="back" />
      <BookCover {...props} side="front" />
      <BookPages {...props} />
    </>
  );
}
