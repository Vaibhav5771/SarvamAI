"use client";

import { Html } from "@react-three/drei";
import * as THREE from "three";

import hall from "../../data/interior.json" with { type: "json" };
import type { Book } from "./books";

const HALF = 150; // pixels: half of the widest tag
const HEADER = 150; // the page's header, and the tag's own height

/** Over the head of its spine, a little out from the row. */
const tagPlace = ({ x, y, h, front }: Book): [number, number, number] => [x, y + h + 0.03, Math.min(front + 0.09, hall.cabinet.depth / 2)];

/** Over the book, but always inside the picture. */
function calculate(el: THREE.Object3D, camera: THREE.Camera, { width, height }: { width: number; height: number }) {
  const p = new THREE.Vector3().setFromMatrixPosition(el.matrixWorld).project(camera);
  const half = Math.min(HALF, width / 2);
  return [THREE.MathUtils.clamp(((p.x + 1) / 2) * width, half, width - half), Math.max(((1 - p.y) / 2) * height, HEADER)];
}

/** Title and author of the book pointed at. The page's own controls say the same to a screen reader. */
export function BookTag({ book }: { book: Book }) {
  return (
    <Html position={tagPlace(book)} calculatePosition={calculate} zIndexRange={[10, 0]} pointerEvents="none">
      <div className="dark pointer-events-none absolute bottom-0 w-max max-w-[17rem] -translate-x-1/2 animate-in rounded-lg bg-background/85 px-3.5 py-2 text-center text-foreground shadow-lg duration-150 select-none fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none">
        <p className="font-serif text-[0.95rem] leading-snug">{book.title}</p>
        <p className="text-xs text-muted-foreground">{book.author}</p>
      </div>
    </Html>
  );
}
