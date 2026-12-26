"use client";

import { type ThreeEvent, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useImperativeHandle, useLayoutEffect, useMemo } from "react";

import type { Genre } from "../../CameraController/hall";
import type { BakedRow } from "../InteriorScene/bookModel";
import type { Book } from "../InteriorScene/books";
import type { bookLooks, cabinetLooks } from "../InteriorScene/looks";
import { BookInHand, type Stage } from "./BookInHand";
import { BookModel } from "./BookModel";
import type { Printed } from "./bookPages";
import type { Turner } from "./PageTurnController";

/** What the open book needs from the page around the picture, and tells it. */
export type Reading = {
  pages: Printed[];
  turner: RefObject<Turner | null>;
  /** pixels of the picture's right side a panel covers */
  aside: number;
  onTurned: (turned: number, focus: number) => void;
};

type Props = {
  genre: Genre;
  book: Book;
  /** how many titles share the painted sheet */
  count: number;
  row: BakedRow;
  looks: ReturnType<typeof bookLooks>;
  cabinet: ReturnType<typeof cabinetLooks>;
  /** the light its cabinet stands in now, and in which a chosen one does */
  lamps: { level: number };
  lit: number;
  /** where it should go; it sets out from wherever it is */
  stage: Stage;
  reading: Reading;
  onHover: (id: string | null) => void;
  /** it stands in its row again and may be taken for the baked one */
  onHome: () => void;
};

/** Any one titled book as an object of its own: out of its row, into the reader's hands, open, and home again.
    While mounted it stands in for the baked book, first in the very same place and light; its place in the row is
    never written to, so going home is always exact. */
export function OpenBookScene({ genre, book, count, row, looks, cabinet, lamps, lit, stage, reading, onHover, onHome }: Props) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const held = useMemo(() => new BookInHand(book, row, count, looks, { now: () => lamps.level, full: lit }, get), [book, row, count, looks, lamps, lit, get]);
  const slot = useMemo(() => row.slot(book), [row, book]);
  useEffect(() => () => held.dispose(), [held]);
  useEffect(() => () => slot.dispose(), [slot]);

  const { pages, turner, aside, onTurned } = reading;
  useImperativeHandle(turner, () => held.turner, [held]);
  useLayoutEffect(() => held.tell(onTurned, onHome), [held, onTurned, onHome]);

  // In one commit the baked book goes and this one stands in its place.
  useLayoutEffect(() => {
    looks.share(cabinet.title.map);
    looks.stamp(held.rig.stamp);
    row.leaveOut(book);
    return () => row.leaveOut(null);
  }, [row, book, held, looks, cabinet]);

  useEffect(() => held.setType(getComputedStyle(document.documentElement).getPropertyValue("--font-literata").trim() || "serif"), [held]);
  useLayoutEffect(() => held.go(stage), [held, stage]);
  useEffect(() => held.setPages(pages), [held, pages, stage]);
  useEffect(() => held.setAside(aside), [held, aside]);
  useEffect(() => {
    const id = requestAnimationFrame(() => held.refit()); // once the camera has taken the new shape
    return () => cancelAnimationFrame(id);
  }, [held, size]);

  const open = stage === "hands";
  return (
    <>
      <primitive
        object={held.group}
        name={`book:${genre.id}:${book.id}`}
        onPointerDown={
          open
            ? (e: ThreeEvent<PointerEvent>) => {
                e.stopPropagation();
                if (e.button === 0) held.press(e.point, e.nativeEvent);
              }
            : undefined
        }
        onPointerMove={
          open
            ? (e: ThreeEvent<PointerEvent>) => {
                e.stopPropagation();
                onHover(held.turner.can(held.wayAt(e.point)) ? genre.id : null);
              }
            : undefined
        }
        onClick={open ? (e: ThreeEvent<MouseEvent>) => e.stopPropagation() : undefined} // not a click past the book
      >
        <BookModel rig={held.rig} looks={looks} />
      </primitive>
      <mesh geometry={slot} material={cabinet["books:vertex"]} />
    </>
  );
}
