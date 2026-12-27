"use client";

import { type ThreeEvent, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";

import type { Genre } from "../../CameraController/hall";
import hall from "../../data/interior.json" with { type: "json" };
import { OpenBookScene, type Reading } from "../OpenBookScene/OpenBookScene";
import { type InteriorTextures, useInteriorModel } from "./assets";
import { BakedRow } from "./bookModel";
import { booksOf, type Upload } from "./books";
import { BookTag } from "./BookTag";
import { BookTargets } from "./BookTargets";
import { CabinetDoors } from "./CabinetDoors";
import { doorAt } from "./doors";
import { bookLooks, cabinetLooks, dress } from "./looks";
import { shelved } from "./ownBooks";
import { ownCabinet } from "./ownCabinet";
import { SignText } from "./SignText";
import { SpineTitles } from "./SpineTitles";

const { depth, sign } = hall.cabinet;
const DRAG = 6; // pixels: more than this was looking around, not a click

/** How much of its light a cabinet shows; `behind` a book in the reader's hands. */
const LIGHT = { behind: 0.5, plain: 1, hovered: 1.38, chosen: 1.22, dimmed: 0.5, dimmedHovered: 0.95 };

type Props = {
  /** one entry of data/interior.json; its id names the cabinet's node in the model */
  genre: Genre;
  /** the reader's own books, when it is their cabinet */
  own?: Upload[];
  textures: InteriorTextures;
  /** the pointer or the keyboard is on it */
  highlighted: boolean;
  /** "chosen": the reader is on the way to it or before it; "other": to a different one; null: nobody chose */
  role: "chosen" | "other" | null;
  /** the door the reader opened, counted from the left; null while all are shut */
  door: number | null;
  /** the reader stands before that door, so its books answer to the pointer */
  reading: boolean;
  /** the book pointed at, and the one in the reader's hands, by their id in books.ts */
  pointed: number | null;
  book: number | null;
  open: Reading;
  onHover: (id: string | null) => void;
  onSelect: (id: string, door: number) => void;
  onPoint: (book: number | null) => void;
  onPick: (book: number) => void;
};

/** One genre's bookcase: white laminate, books, glazed doors and a lit sign, placed and labelled from its entry in the data.
    Chosen, it brightens and the others dim; its doors stay shut until the reader clicks one. */
export function GenreCabinet({ genre, own, textures, highlighted, role, door, reading, pointed, book, open, onHover, onSelect, onPoint, onPick }: Props) {
  const { nodes } = useInteriorModel();
  const { width, height } = genre;
  const invalidate = useThree((s) => s.invalidate);
  const looks = useMemo(() => cabinetLooks(textures, genre.back), [textures, genre.back]);
  const list = useMemo(() => (own ? shelved(own) : booksOf(genre)), [own, genre]);
  const model = useMemo(() => {
    const copy = own ? ownCabinet(nodes, list) : nodes[genre.id].clone(true);
    copy.position.set(0, 0, 0); // the data says where it stands, not the model
    copy.rotation.set(0, 0, 0);
    return dress(copy, looks);
  }, [nodes, genre.id, own, list, looks]);

  // Titles are too small to read from anywhere else, so a cabinet prints them when it is first chosen.
  const [printed, setPrinted] = useState(false);
  if (role === "chosen" && !printed) setPrinted(true);

  const row = useMemo(() => {
    const mesh = printed && model.getObjectByName(`${genre.id}-books`);
    return mesh instanceof THREE.Mesh ? new BakedRow(mesh) : null;
  }, [printed, model, genre.id]);

  // One book moves at a time: the next one waits until the last stands in its row again.
  const [live, setLive] = useState<number | null>(null);
  const wanted = book ?? pointed;
  if (live !== null && !list[live]) setLive(null); // taken out of the library
  else if (live === null && wanted !== null && list[wanted]) setLive(wanted);
  const stage = live !== wanted ? "shelf" : live === book ? "hands" : "peek";

  // Everything on the cabinet catches more or less light together, as if its lamps were turned up or down.
  const lamps = useMemo(() => {
    const parts = Object.values(looks).flatMap((m) => {
      const color = "color" in m ? m.color : m.uniforms.color?.value;
      return color instanceof THREE.Color ? [{ color, plain: color.clone() }] : [];
    });
    return { level: 1, apply: () => parts.forEach((p) => p.color.copy(p.plain).multiplyScalar(lamps.level)) };
  }, [looks]);
  const bound = useMemo(() => bookLooks(textures), [textures]);
  const level = role === "other" ? (highlighted ? LIGHT.dimmedHovered : LIGHT.dimmed) : role === "chosen" ? (book !== null ? LIGHT.behind : LIGHT.chosen) : highlighted ? LIGHT.hovered : LIGHT.plain;
  useEffect(() => {
    const tween = gsap.to(lamps, {
      level,
      duration: highlighted ? 0.3 : level === LIGHT.behind ? 1.2 : 0.7,
      ease: "power2.out",
      onUpdate: () => {
        lamps.apply();
        invalidate();
      },
    });
    return () => void tween.kill();
  }, [lamps, level, highlighted, invalidate]);

  const mouse = (e: ThreeEvent<PointerEvent>) => e.pointerType === "mouse" && e.buttons === 0;
  const reachable = useMemo(() => list.filter((b) => doorAt(genre, b.x) === door), [list, genre, door]);
  return (
    <group position={[genre.at[0], hall.room.floor, genre.at[1]]} rotation-y={THREE.MathUtils.degToRad(genre.facing)}>
      <primitive object={model} />
      <SignText text={genre.label} width={width - 0.3} height={sign - 0.1} position={[0, height - sign / 2, depth / 2 + 0.034]} material={looks.sign} />
      {printed && <SpineTitles list={list} out={live} material={looks.title} />}
      {row && live !== null && list[live] && (
        <OpenBookScene
          key={`book-${live}`}
          genre={genre}
          book={list[live]}
          count={list.length}
          row={row}
          looks={bound}
          cabinet={looks}
          lamps={lamps}
          lit={LIGHT.chosen}
          stage={stage}
          reading={open}
          onHover={onHover}
          onHome={() => setLive(null)}
        />
      )}
      {pointed !== null && list[pointed] && book === null && <BookTag key={`tag-${pointed}`} book={list[pointed]} />}
      {/* A door waits for the book that came out of it. */}
      <CabinetDoors genre={genre} frame={looks.door} glass={looks.pane} shadow={looks.shadow} door={live === null || !list[live] ? door : doorAt(genre, list[live].x)} />
      {row && reading && <BookTargets row={row} books={reachable} drag={DRAG} onPoint={onPoint} onPick={onPick} />}
      {/* One plain box takes the pointer for hundreds of books. Unseen, but still hit. */}
      <mesh
        visible={false}
        position-y={height / 2}
        onPointerMove={(e) => {
          e.stopPropagation(); // move, not enter: the walk can bring a cabinet under a resting pointer
          if (mouse(e)) onHover(genre.id);
        }}
        onPointerOut={() => onHover(null)}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta <= DRAG) onSelect(genre.id, doorAt(genre, e.object.worldToLocal(e.point.clone()).x));
        }}
      >
        <boxGeometry args={[width, height, depth + 0.1]} />
      </mesh>
    </group>
  );
}
