"use client";

import { Html } from "@react-three/drei";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import type { DeskBook } from "@/features/uploads/state";

import { FRONT_DESK } from "../../data/cabinets";
import hall from "../../data/interior.json" with { type: "json" };
import { contactShadow } from "../AudiobookScene/models";
import type { InteriorTextures } from "../InteriorScene/assets";
import { deskThings } from "../InteriorScene/looks";
import { BroughtBook } from "./BroughtBook";
import { CARD_COMES, CARD_FROM, DESK_TOP, layoutOf, placed } from "./frontDesk";
import { cardStand, computer, LEANS, plinth } from "./models";
import { paintScreen } from "./paintScreen";

const DRAG = 6; // pixels: more than this was looking around, not a click

type Props = {
  textures: InteriorTextures;
  highlighted: boolean;
  /** the reader is on the way to the desk, or at it */
  chosen: boolean;
  /** the book they are bringing, once there is one */
  book: DeskBook | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string, door: number) => void;
};

/** What stands on the front desk. The desk is the room's own; these are made in the page, so they need no bake. */
export function FrontDeskScene({ textures, highlighted, chosen, book, onHover, onSelect }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const aspect = useThree((s) => s.size.width / s.size.height);
  const looks = useMemo(() => deskThings(textures), [textures]);
  const shadow = useMemo(() => contactShadow(), []);
  const filling = !!book && !book.open && !book.leaving;

  const things = useMemo(() => {
    const layout = layoutOf(aspect);
    const shown = placed(layout.book, aspect);
    const at = new THREE.Vector3(...shown.at);
    return { pc: computer(layout.screen, aspect), at, height: shown.height, rest: plinth(at, shown.width, shown.height), card: layout.card && cardStand(layout.card, aspect) };
  }, [aspect]);
  // On an upright screen the book rises before the computer while its card is written.
  const held = useMemo(() => {
    const shown = placed(layoutOf(aspect, filling).book, aspect);
    return { at: new THREE.Vector3(...shown.at), height: shown.height };
  }, [aspect, filling]);
  useEffect(() => invalidate(), [things, held, invalidate]);

  const picture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 640;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    return t;
  }, []);
  useEffect(() => {
    paintScreen(picture, !filling);
    invalidate();
  }, [picture, filling, invalidate]);
  useEffect(() => () => picture.dispose(), [picture]);

  const card = useRef<THREE.Group>(null);
  const way = useRef({ in: 0 });
  useEffect(() => {
    const move = () => {
      if (!card.current) return;
      card.current.position.x = CARD_FROM * (1 - way.current.in);
      card.current.visible = way.current.in > 0.01;
      invalidate();
    };
    move();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tween = gsap.to(way.current, { in: filling ? 1 : 0, duration: still ? 0 : CARD_COMES, ease: filling ? "power3.out" : "power2.in", onUpdate: move });
    return () => void tween.kill();
  }, [filling, things, invalidate]);

  const { pc, rest } = things;
  const { x, z } = hall.desk;
  return (
    <>
      <mesh geometry={pc.stand.shape} material={looks.metal} />
      <group position={pc.middle} quaternion={LEANS}>
        <mesh geometry={pc.body} material={looks.black} />
        <mesh geometry={pc.screen}>
          <meshBasicMaterial map={picture} toneMapped={false} />
        </mesh>
      </group>
      {aspect >= 1 && (
        <group position={[pc.middle.x, DESK_TOP + 0.001, -9.53]}>
          <mesh geometry={pc.board} material={looks.metal} />
          <mesh geometry={pc.keys} material={looks.black} />
        </group>
      )}
      <mesh rotation-x={-Math.PI / 2} position={pc.stand.foot} material={shadow} scale={0.42}>
        <planeGeometry />
      </mesh>

      <mesh geometry={rest.block} material={looks.black} />
      <mesh rotation-x={-Math.PI / 2} position={rest.foot} material={shadow} scale={0.3}>
        <planeGeometry />
      </mesh>
      {book && <BroughtBook book={book} textures={textures} at={held.at} height={held.height} from={pc.middle.clone().add(new THREE.Vector3(aspect < 1 ? 0 : -pc.width / 2, aspect < 1 ? -pc.height / 2 : 0, 0))} />}

      {things.card && (
        <group ref={card} visible={false}>
          <mesh geometry={things.card.stand.shape} material={looks.black} />
          <mesh geometry={things.card.card} material={looks.brick} position={things.card.middle} quaternion={LEANS} />
        </group>
      )}

      {highlighted && !chosen && (
        <Html position={[0, DESK_TOP + 0.62, z[1]]} zIndexRange={[10, 0]} pointerEvents="none">
          <div className="dark pointer-events-none absolute bottom-0 w-max -translate-x-1/2 animate-in rounded-lg bg-background/85 px-3.5 py-2 text-center text-foreground shadow-lg duration-150 select-none fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none">
            <p className="font-serif text-[0.95rem] leading-snug">Front Desk</p>
            <p className="text-xs text-muted-foreground">Bring your own book</p>
          </div>
        </Html>
      )}
      {/* The desk and what is on it answer to the pointer as one. Unseen, but still hit. */}
      <mesh
        visible={false}
        position={[(x[0] + x[1]) / 2, (hall.room.floor + DESK_TOP + 0.55) / 2, (z[0] + z[1]) / 2]}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (e.pointerType === "mouse" && e.buttons === 0) onHover(FRONT_DESK);
        }}
        onPointerOut={() => onHover(null)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta <= DRAG) onSelect(FRONT_DESK, 0);
        }}
      >
        <boxGeometry args={[x[1] - x[0], DESK_TOP + 0.55 - hall.room.floor, z[1] - z[0]]} />
      </mesh>
    </>
  );
}
