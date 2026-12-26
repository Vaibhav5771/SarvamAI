"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

const PX_PER_M = 600; // sharp from the viewing spot on a dense screen

type Props = { text: string; width: number; height: number; position: [number, number, number]; material: THREE.MeshBasicMaterial };

function paint(texture: THREE.CanvasTexture<HTMLCanvasElement>, text: string, family: string) {
  const { width, height } = texture.image;
  const c = texture.image.getContext("2d");
  if (!c) return;
  const setSize = (size: number) => {
    c.font = `500 ${size}px ${family}`;
    c.letterSpacing = `${size * 0.1}px`;
  };
  c.clearRect(0, 0, width, height);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.textBaseline = "middle";
  let size = height * 0.78;
  setSize(size);
  size *= Math.min(1, (width * 0.96) / c.measureText(text).width); // long genre names shrink to fit
  setSize(size);
  c.fillText(text, width / 2 + size * 0.05, height * 0.53);
  texture.needsUpdate = true;
}

/** Letters on a sign or a wall, set in the same serif as the rest of Smriti. */
export function SignText({ text, width, height, position, material }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width * PX_PER_M;
    canvas.height = height * PX_PER_M;
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    return t;
  }, [width, height]);

  useEffect(() => {
    let gone = false;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-literata").trim() || "serif";
    const draw = () => {
      if (gone) return;
      paint(texture, text, family);
      invalidate();
    };
    draw();
    document.fonts.load(`500 64px ${family}`, text).then(draw, () => {});
    return () => {
      gone = true;
    };
  }, [texture, text, invalidate]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh position={position} renderOrder={5}>
      <planeGeometry args={[width, height]} />
      <primitive object={material} attach="material" map={texture} />
    </mesh>
  );
}
