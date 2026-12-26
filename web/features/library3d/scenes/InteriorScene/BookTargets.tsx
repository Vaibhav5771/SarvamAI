"use client";

import type { ThreeEvent } from "@react-three/fiber";
import { useCallback, useRef } from "react";
import * as THREE from "three";

import type { BakedRow } from "./bookModel";
import { type Book, bookAt } from "./books";

type Props = {
  row: BakedRow;
  /** the titled books that can be reached */
  books: Book[];
  /** more pixels than this was looking around, not a click */
  drag: number;
  onPoint: (book: number | null) => void;
  onPick: (book: number) => void;
};

/** What the pointer meets of the books: the row's own baked shape, unseen, each titled book under its own id.
    A book that leans out is still pointed at where it stood, so it never flickers. */
export function BookTargets({ row, books, drag, onPoint, onPick }: Props) {
  const mesh = useRef<THREE.Mesh>(null);

  // The cabinet's own box stands before its books and takes every pointer that reaches it, so a titled book
  // answers as the nearest thing on the ray. Anything else in the row is left to the box.
  const raycast = useCallback(
    (raycaster: THREE.Raycaster, hits: THREE.Intersection[]) => {
      const self = mesh.current;
      if (!self?.parent) return;
      const met: THREE.Intersection[] = [];
      THREE.Mesh.prototype.raycast.call(self, raycaster, met);
      const first = met.sort((a, b) => a.distance - b.distance)[0];
      if (!first) return;
      const { x, y } = self.parent.worldToLocal(first.point.clone());
      const book = bookAt(books, x, y);
      if (book) hits.push({ ...first, distance: 0, instanceId: book.id });
    },
    [books],
  );

  return (
    <mesh
      ref={mesh}
      visible={false}
      geometry={row.whole}
      position={row.mesh.position}
      scale={row.mesh.scale}
      raycast={raycast}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (e.pointerType === "mouse" && e.buttons === 0) onPoint(e.instanceId!);
      }}
      onPointerOut={() => onPoint(null)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (e.delta <= drag) onPick(e.instanceId!);
      }}
    />
  );
}
