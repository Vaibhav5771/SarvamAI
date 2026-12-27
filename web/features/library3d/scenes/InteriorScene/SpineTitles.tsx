"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo } from "react";
import * as THREE from "three";

import type { Book } from "./books";

const ROW = 64; // pixels across one spine
const LONG = 512; // and along it
const COLUMNS = 2;

/** Where a book's strip lies on the sheet: its start, and its size along and across the spine. */
export function cellOf(id: number, count: number) {
  const rows = Math.ceil(count / COLUMNS);
  return { u: (id % COLUMNS) / COLUMNS, v: 1 - Math.floor(id / COLUMNS) / rows, du: 1 / COLUMNS, dv: 1 / rows };
}

/** Every spine's lettering on one sheet, a strip each. */
function paint(texture: THREE.CanvasTexture<HTMLCanvasElement>, list: Book[], family: string) {
  const c = texture.image.getContext("2d");
  if (!c) return;
  c.clearRect(0, 0, texture.image.width, texture.image.height);
  c.textBaseline = "middle";
  list.forEach(({ w, h, dark, title, author }, i) => {
    const [x, y] = [(i % COLUMNS) * LONG, Math.floor(i / COLUMNS) * ROW + ROW / 2];
    // The strip is stretched over the spine, so letters are drawn squeezed by the difference.
    const squeeze = (LONG / h) * (w / ROW);
    const line = (text: string, size: number, weight: number, room: number, at: number, align: "left" | "right") => {
      c.font = `${weight} ${size}px ${family}`;
      const scale = Math.min(1, room / (c.measureText(text).width * squeeze));
      c.save();
      c.translate(at, y);
      c.scale(squeeze * scale, scale);
      c.textAlign = align;
      c.fillText(text, 0, 2);
      c.restore();
    };
    c.fillStyle = dark ? "#1c130c" : "#f6e2b0";
    line(title, 38, 600, LONG * 0.64, x + LONG * 0.05, "left");
    line(author, 27, 500, LONG * 0.22, x + LONG * 0.95, "right");
    c.fillRect(x + LONG * 0.018, y - ROW / 2 + 5, 4, ROW - 10);
    c.fillRect(x + LONG * 0.978, y - ROW / 2 + 5, 4, ROW - 10);
  });
  texture.needsUpdate = true;
}

/** The sheet for a list of books: its size, and the lettering on it. */
function blankSheet(count: number) {
  const canvas = document.createElement("canvas");
  canvas.width = LONG * COLUMNS;
  canvas.height = ROW * Math.ceil(count / COLUMNS);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}
export function spineSheet(list: Book[], family: string) {
  const t = blankSheet(list.length);
  paint(t, list, family);
  return t;
}

/** Six corners to a title: fold away those of one book, or of none. */
function leaveOut(geometry: THREE.BufferGeometry, id: number | null) {
  const index = geometry.index!;
  for (let i = 0; i < index.count; i++) index.setX(i, Math.floor(i / 6) * 4 + (Math.floor(i / 6) === id ? 0 : [0, 1, 2, 0, 2, 3][i % 6]));
  index.needsUpdate = true;
}

/** Titles and authors on a cabinet's wider spines, reading downward: one sheet and one mesh for all of them.
    Which spines, and where they stand, comes from the bake (data/spines.json). `out` is the book taken from its row, which carries its own title. */
export function SpineTitles({ list, out, material }: { list: Book[]; out: number | null; material: THREE.MeshBasicMaterial }) {
  const invalidate = useThree((s) => s.invalidate);

  const geometry = useMemo(() => {
    const [position, uv, index]: number[][] = [[], [], []];
    list.forEach(({ x, y, w, h, front }, i) => {
      const { u, v, du, dv } = cellOf(i, list.length);
      // from the top of the spine to its foot is from the start of the strip to its end
      for (const [sx, sy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        position.push(x + (sx * w) / 2, y + sy * h, front + 0.0014);
        uv.push(u + (1 - sy) * du, v - (sx < 0 ? dv : 0));
      }
      index.push(...[0, 1, 2, 0, 2, 3].map((k) => i * 4 + k));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g.setIndex(index);
  }, [list]);

  useLayoutEffect(() => {
    if (out === null) return;
    leaveOut(geometry, out);
    return () => leaveOut(geometry, null);
  }, [geometry, out]);

  const texture = useMemo(() => blankSheet(list.length), [list]);

  useEffect(() => {
    let gone = false;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-literata").trim() || "serif";
    const draw = () => {
      if (gone) return;
      paint(texture, list, family);
      invalidate();
    };
    draw();
    document.fonts.load(`600 38px ${family}`).then(draw, () => {});
    return () => {
      gone = true;
    };
  }, [texture, list, invalidate]);
  useEffect(() => () => texture.dispose(), [texture]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} renderOrder={1.2}>
      <primitive object={material} attach="material" map={texture} />
    </mesh>
  );
}
