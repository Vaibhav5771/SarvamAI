"use client";

import { type ThreeEvent, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";

import type { Genre } from "../../CameraController/hall";
import hall from "../../data/interior.json" with { type: "json" };
import { type InteriorTextures, useInteriorModel } from "./assets";
import { CabinetDoors } from "./CabinetDoors";
import { doorAt } from "./doors";
import { cabinetLooks, dress } from "./looks";
import { SignText } from "./SignText";
import { SpineTitles } from "./SpineTitles";

const { depth, sign } = hall.cabinet;
const DRAG = 6; // pixels: more than this was looking around, not a click

/** How much of its light a cabinet shows. */
const LIGHT = { plain: 1, hovered: 1.38, chosen: 1.22, dimmed: 0.5, dimmedHovered: 0.95 };

type Props = {
  /** one entry of data/interior.json; its id names the cabinet's node in the model */
  genre: Genre;
  textures: InteriorTextures;
  /** the pointer or the keyboard is on it */
  highlighted: boolean;
  /** "chosen": the reader is on the way to it or before it; "other": to a different one; null: nobody chose */
  role: "chosen" | "other" | null;
  /** the door the reader opened, counted from the left; null while all are shut */
  door: number | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string, door: number) => void;
};

/** One genre's bookcase: walnut, books, glazed doors and a lit sign, placed and labelled from its entry in the data.
    Chosen, it brightens and the others dim; its doors stay shut until the reader clicks one. */
export function GenreCabinet({ genre, textures, highlighted, role, door, onHover, onSelect }: Props) {
  const { nodes } = useInteriorModel();
  const { width, height } = genre;
  const invalidate = useThree((s) => s.invalidate);
  const looks = useMemo(() => cabinetLooks(textures, genre.back), [textures, genre.back]);
  const model = useMemo(() => {
    const copy = nodes[genre.id].clone(true);
    copy.position.set(0, 0, 0); // the data says where it stands, not the model
    copy.rotation.set(0, 0, 0);
    return dress(copy, looks);
  }, [nodes, genre.id, looks]);

  // Titles are too small to read from anywhere else, so a cabinet prints them when it is first chosen.
  const [printed, setPrinted] = useState(false);
  if (role === "chosen" && !printed) setPrinted(true);

  // Everything on the cabinet catches more or less light together, as if its lamps were turned up or down.
  const lamps = useMemo(() => {
    const parts = Object.values(looks).flatMap((m) => {
      const color = "color" in m ? m.color : m.uniforms.color?.value;
      return color instanceof THREE.Color ? [{ color, plain: color.clone() }] : [];
    });
    return { level: 1, apply: () => parts.forEach((p) => p.color.copy(p.plain).multiplyScalar(lamps.level)) };
  }, [looks]);
  const level = role === "other" ? (highlighted ? LIGHT.dimmedHovered : LIGHT.dimmed) : role === "chosen" ? LIGHT.chosen : highlighted ? LIGHT.hovered : LIGHT.plain;
  useEffect(() => {
    const tween = gsap.to(lamps, {
      level,
      duration: highlighted ? 0.3 : 0.7,
      ease: "power2.out",
      onUpdate: () => {
        lamps.apply();
        invalidate();
      },
    });
    return () => void tween.kill();
  }, [lamps, level, highlighted, invalidate]);

  const mouse = (e: ThreeEvent<PointerEvent>) => e.pointerType === "mouse" && e.buttons === 0;
  return (
    <group position={[genre.at[0], hall.room.floor, genre.at[1]]} rotation-y={THREE.MathUtils.degToRad(genre.facing)}>
      <primitive object={model} />
      <SignText text={genre.label} width={width - 0.3} height={sign - 0.1} position={[0, height - sign / 2, depth / 2 + 0.034]} material={looks.sign} />
      {printed && <SpineTitles genre={genre} material={looks.title} />}
      <CabinetDoors genre={genre} frame={looks.door} glass={looks.pane} shadow={looks.shadow} door={door} />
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
