"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

import type { Genre } from "../../CameraController/hall";
import books from "../../data/books.json";
import spines from "../../data/spines.json";

const ROW = 64; // pixels across one spine
const LONG = 512; // and along it
const COLUMNS = 2;

type Spine = { x: number; z: number; w: number; h: number; front: number; dark: boolean; title: string; author: string };

/** The longest titles go on the tallest books. */
function printed(id: Genre["id"]): Spine[] {
  const key = id as keyof typeof books;
  const names = [...books[key]].sort((a, b) => b.join().length - a.join().length);
  return [...spines[key]]
    .sort((a, b) => b[3] - a[3])
    .slice(0, names.length)
    .map(([x, z, w, h, front, dark], i) => ({ x, z, w, h, front, dark: !!dark, title: names[i][0], author: names[i][1] }));
}

/** Every spine's lettering on one sheet, a strip each. */
function paint(texture: THREE.CanvasTexture<HTMLCanvasElement>, list: Spine[], family: string) {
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

/** Titles and authors on a cabinet's wider spines, reading downward: one sheet and one mesh for all of them.
    Which spines, and where they stand, comes from the bake (data/spines.json). */
export function SpineTitles({ genre, material }: { genre: Genre; material: THREE.MeshBasicMaterial }) {
  const invalidate = useThree((s) => s.invalidate);
  const list = useMemo(() => printed(genre.id), [genre.id]);

  const geometry = useMemo(() => {
    const rows = Math.ceil(list.length / COLUMNS);
    const [position, uv, index]: number[][] = [[], [], []];
    list.forEach(({ x, z, w, h, front }, i) => {
      const [u, v] = [(i % COLUMNS) / COLUMNS, 1 - Math.floor(i / COLUMNS) / rows];
      // from the top of the spine to its foot is from the start of the strip to its end
      for (const [sx, sy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        position.push(x + (sx * w) / 2, z + sy * h, front + 0.0014);
        uv.push(u + (1 - sy) / COLUMNS, v - (sx < 0 ? 1 : 0) / rows);
      }
      index.push(...[0, 1, 2, 0, 2, 3].map((k) => i * 4 + k));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g.setIndex(index);
  }, [list]);

  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = LONG * COLUMNS;
    canvas.height = ROW * Math.ceil(list.length / COLUMNS);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    return t;
  }, [list]);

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
