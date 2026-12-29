"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

import hall from "../../data/interior.json" with { type: "json" };
import portraits from "../../data/portraits.json" with { type: "json" };
import { join, lit } from "../AudiobookScene/models";
import type { InteriorTextures } from "./assets";
import { hallLooks, signMaterial } from "./looks";
import { SignText } from "./SignText";

/** A framed portrait for each genre's cabinet, with the person's name under it, hung on the wall nearest to it: the far
    wall, or a side wall for the free-standing cabinets. data/portraits.json says who and where. */

/** Height of a frame's middle over the floor: above a standing reader's eyes, clear of the tables and lamps before the wall. */
const MIDDLE = 2.05;
const FRAME = { width: 0.48, height: 0.62, rail: 0.022, depth: 0.034 };
const PICTURE = { width: 0.36, height: 0.48 }; // 3:4, as the files are

function frameModel() {
  const { width, height, rail, depth } = FRAME;
  const bar = (w: number, h: number, x: number, y: number) => new THREE.BoxGeometry(w, h, depth).translate(x, y, depth / 2);
  const [x, y] = [(width - rail) / 2, (height - rail) / 2];
  const rails = [bar(width, rail, 0, y), bar(width, rail, 0, -y), bar(rail, height - 2 * rail, x, 0), bar(rail, height - 2 * rail, -x, 0)];
  return {
    black: join(rails.map((g) => lit(g, 1.2))),
    mount: lit(new THREE.PlaneGeometry(width - 2 * rail, height - 2 * rail).translate(0, 0, depth * 0.35), 0.8),
  };
}

type Model = ReturnType<typeof frameModel>;
type Looks = { black: THREE.Material; white: THREE.Material };

type Portrait = (typeof portraits)[number];

function PortraitFrame({ id, name, x, z, turn, scale, model, looks }: Portrait & { model: Model; looks: Looks }) {
  const invalidate = useThree((s) => s.invalidate);
  // A little under full white, so the print sits in the room's light and doesn't glow.
  const print = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.72, 0.72, 0.72), visible: false }), []);
  const ink = useMemo(() => signMaterial(0.02, 0.02, 0.021), []);

  useEffect(() => {
    let gone = false;
    const texture = new THREE.TextureLoader().load(`/library/portraits/${id}.webp`, () => {
      if (gone) return;
      print.map = texture;
      print.visible = true;
      print.needsUpdate = true;
      invalidate();
    });
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 16;
    return () => {
      gone = true;
      texture.dispose();
    };
  }, [id, print, invalidate]);

  return (
    <group position={[x, hall.room.floor + MIDDLE, z]} rotation-y={THREE.MathUtils.degToRad(turn)} scale={scale}>
      <mesh geometry={model.black} material={looks.black} />
      <mesh geometry={model.mount} material={looks.white} />
      <mesh position-z={FRAME.depth * 0.35 + 0.001} material={print}>
        <planeGeometry args={[PICTURE.width, PICTURE.height]} />
      </mesh>
      <SignText text={name} width={0.5} height={0.07} position={[0, -FRAME.height / 2 - 0.085, 0.004]} material={ink} />
    </group>
  );
}

export function Portraits({ textures }: { textures: InteriorTextures }) {
  const model = useMemo(() => frameModel(), []);
  const looks = useMemo(() => {
    const all = hallLooks(textures);
    return { black: all["black:vertex"], white: all["white:vertex"] };
  }, [textures]);
  return (
    <>
      {portraits.map((p) => (
        <PortraitFrame key={p.id} {...p} model={model} looks={looks} />
      ))}
    </>
  );
}
