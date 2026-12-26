"use client";

import { Html } from "@react-three/drei";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { paintFromAfar } from "@/features/audiobooks/fromAfar";
import { SHOWN, Welcome } from "@/features/audiobooks/Welcome";

import type { Listening } from "../../CameraController/InteriorCamera";
import hall from "../../data/interior.json" with { type: "json" };
import type { InteriorTextures } from "../InteriorScene/assets";
import { deskLooks } from "../InteriorScene/looks";
import { HUNG, headphonesPose, seatedEye, tabletPose, TIMES, TOP, wearing } from "./desk";
import { clearGlass, contactShadow, headphones, headphoneStand, tablet, tabletStand } from "./models";
import { DESK, TABLET, tabletSize } from "./screen";

const DRAG = 6; // pixels: more than this was looking around, not a click
const GLOW = 1.7; // times its own light while pointed at
const PX = 4000; // of the tablet's screen, to a metre
const FAR_PX = 1200; // and of its picture from across the hall
const BEHIND = [-1, -1]; // the canvas, which .library-canvas keeps it inside of

type Props = {
  textures: InteriorTextures;
  /** the pointer or the keyboard is on it */
  highlighted: boolean;
  /** the reader is on the way to the desk, or at it */
  near: boolean;
  /** the reader stands at the desk, so the headphones can be taken */
  arrived: boolean;
  listening: Listening;
  onHover: (id: string | null) => void;
  onSelect: (id: string, door: number) => void;
  /** the headphones are on */
  onWorn: () => void;
};

/** Scene 7: one seat of the hall's first reading table, with headphones and a tablet to hear the library's books.
    The table, its chairs and its lamp are the room's own; only the things on it are new. */
export function AudiobookScene({ textures, highlighted, near, arrived, listening, onHover, onSelect, onWorn }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  const upright = useThree((s) => s.size.width < s.size.height);
  const looks = useMemo(() => deskLooks(textures), [textures]);
  const worn = useMemo(() => {
    const own = deskLooks(textures); // their own, so they light up alone
    return { looks: own, plain: Object.values(own).map((m) => ({ m, color: m.color.clone() })) };
  }, [textures]);
  const shadow = useMemo(() => contactShadow(), []);
  const hole = useMemo(() => clearGlass(), []);
  const pair = useMemo(() => headphones(), []);
  const post = useMemo(() => headphoneStand(), []);
  const { width, height } = tabletSize(upright ? 0.5 : 2);
  const slab = useMemo(() => tablet(width, height), [width, height]);
  const { foot, arm } = useMemo(() => {
    const back = new THREE.Vector3(0, 0, -TABLET.thick).applyQuaternion(tabletPose.quaternion).add(tabletPose.position);
    const away = new THREE.Vector3(0, 0, -0.055).applyQuaternion(tabletPose.quaternion);
    const foot = new THREE.Vector3(back.x + away.x, TOP, back.z + away.z);
    return { foot, arm: tabletStand(back.sub(foot)) };
  }, []);

  const picture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width * FAR_PX;
    canvas.height = height * FAR_PX;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    return t;
  }, [width, height]);
  useEffect(() => {
    let gone = false;
    const serif = getComputedStyle(document.documentElement).getPropertyValue("--font-literata").trim() || "serif";
    const draw = () => {
      if (gone) return;
      paintFromAfar(picture, SHOWN, serif);
      invalidate();
    };
    draw();
    document.fonts.load(`600 64px ${serif}`).then(draw, () => {});
    return () => {
      gone = true;
      picture.dispose();
    };
  }, [picture, invalidate]);

  // The headphones on their way between the stand and the reader's head.
  const group = useRef<THREE.Group>(null);
  const way = useRef({ w: 0, glow: 1, lift: 0 });
  const told = useRef(onWorn);
  useEffect(() => {
    told.current = onWorn;
  });
  const place = useMemo(
    () => () => {
      const { size, invalidate } = get();
      if (!group.current) return;
      const { w, lift } = way.current;
      const { position, quaternion, stretch } = wearing(w, seatedEye(size.width, size.height));
      group.current.position.copy(position).y += lift;
      group.current.quaternion.copy(quaternion);
      group.current.scale.set(stretch, 1, 1);
      group.current.visible = w < 1; // on the head nobody sees them
      invalidate();
    },
    [get],
  );
  useEffect(() => {
    place();
    if (listening !== "in" && listening !== "out") return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const here = way.current;
    const tween = gsap.to(here, {
      w: listening === "in" ? 1 : 0,
      duration: still ? 0 : listening === "in" ? TIMES.wear * (1 - here.w) : TIMES.off * here.w,
      delay: still || listening === "out" ? 0 : TIMES.take,
      ease: "sine.inOut",
      onUpdate: place,
      onComplete: () => {
        place();
        if (listening === "in") told.current();
      },
    });
    return () => void tween.kill();
  }, [listening, place]);

  const lit = highlighted && !listening;
  useEffect(() => {
    const tween = gsap.to(way.current, {
      glow: lit ? GLOW : 1,
      lift: lit ? 0.007 : 0,
      duration: 0.3,
      ease: "power2.out",
      onUpdate: () => {
        worn.plain.forEach(({ m, color }) => m.color.copy(color).multiplyScalar(way.current.glow));
        place();
      },
    });
    return () => void tween.kill();
  }, [lit, worn, place]);

  const { x, z } = hall.tables[0];
  const zone = { x: [x[1] - 1.35, x[1] - 0.02], y: [hall.room.floor, TOP + 0.42], z: [z[0] - 0.05, (z[0] + z[1]) / 2 - 0.2] };
  const middle = (r: number[]) => (r[0] + r[1]) / 2;
  return (
    <>
      <group position={headphonesPose.position} rotation-y={headphonesPose.turn}>
        <mesh geometry={post.walnut} material={looks.walnut} />
        <mesh geometry={post.brass} material={looks.brass} />
        <mesh rotation-x={-Math.PI / 2} position-y={0.0012} material={shadow} scale={0.2}>
          <planeGeometry />
        </mesh>
      </group>
      <group ref={group} position={HUNG}>
        {(["shell", "leather", "brass", "dark"] as const).map((part) => (
          <mesh key={part} geometry={pair[part]} material={worn.looks[part]} frustumCulled={false} />
        ))}
      </group>

      <group position={tabletPose.position} quaternion={tabletPose.quaternion}>
        <mesh geometry={slab.body} material={looks.shell} />
        <mesh geometry={slab.glass} material={looks.dark} />
        <mesh geometry={slab.screen}>
          {/* Near the desk the screen is a hole in the picture, and the page's own HTML stands behind it: sharp as any
              text, and the headphones still pass before it. */}
          {near ? <primitive object={hole} attach="material" /> : <meshBasicMaterial map={picture} toneMapped={false} />}
        </mesh>
        {near && (
          <Html transform distanceFactor={400 / PX} zIndexRange={BEHIND} pointerEvents="none">
            <Welcome width={width * PX} height={height * PX} />
          </Html>
        )}
      </group>
      <group position={foot}>
        <mesh geometry={arm.shell} material={looks.shell} />
        <mesh rotation-x={-Math.PI / 2} position-y={0.0012} material={shadow} scale={0.26}>
          <planeGeometry />
        </mesh>
      </group>

      {lit && (
        <Html position={[headphonesPose.position.x, TOP + 0.31, headphonesPose.position.z]} zIndexRange={[10, 0]} pointerEvents="none">
          <div className="dark pointer-events-none absolute bottom-0 w-max -translate-x-1/2 animate-in rounded-lg bg-background/85 px-3.5 py-2 text-center text-foreground shadow-lg duration-150 select-none fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none">
            <p className="font-serif text-[0.95rem] leading-snug">Smriti Audiobooks</p>
            <p className="text-xs text-muted-foreground">{arrived ? "Put on the headphones" : "Sit down and listen"}</p>
          </div>
        </Html>
      )}
      {/* One plain box takes the pointer for all of it. Unseen, but still hit. */}
      <mesh
        visible={false}
        position={[middle(zone.x), middle(zone.y), middle(zone.z)]}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (e.pointerType === "mouse" && e.buttons === 0) onHover(DESK);
        }}
        onPointerOut={() => onHover(null)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta <= DRAG) onSelect(DESK, 0);
        }}
      >
        <boxGeometry args={[zone.x[1] - zone.x[0], zone.y[1] - zone.y[0], zone.z[1] - zone.z[0]]} />
      </mesh>
    </>
  );
}
