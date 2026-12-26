"use client";

import { useTexture } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

import { EYE } from "../../CameraController/framing";
import exterior from "../../data/exterior.json";
import { CUT_URLS, CUTS, useExteriorTextures } from "../ExteriorScene/assets";
import type { InteriorTextures } from "./assets";

const FAR = CUTS.findIndex((c) => c.name === "far");
const BEHIND = EYE.z + 26; // out of the login page's sight, which looks the other way
const bright = exterior.cutMax;

/** What a reader sees looking back out through the doors: scene 1's own path and lawn, carried on past
    the spot where the login page stands, to a line of trees under the same evening sky. */
export function Grounds({ textures }: { textures: InteriorTextures }) {
  const get = useThree((s) => s.get);
  const { grass } = useExteriorTextures();
  const cuts = useTexture(CUT_URLS); // prepared by Landscape

  useEffect(() => {
    const { scene, invalidate } = get();
    scene.background = textures.sky; // all the way round; scene 1's dome covers only the front
    invalidate();
    return () => {
      scene.background = null;
    };
  }, [get, textures]);

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, EYE.z + 40]}>
        <planeGeometry args={[260, 60]} />
        <meshBasicMaterial map={grass} color={[0.46, 0.42, 0.26]} />
      </mesh>
      <mesh position={[0, CUTS[FAR].h / 2 - 0.4, BEHIND]} rotation-y={Math.PI} renderOrder={1}>
        <planeGeometry args={[CUTS[FAR].w, CUTS[FAR].h]} />
        <meshBasicMaterial map={cuts[FAR]} color={[bright, bright, bright]} transparent premultipliedAlpha alphaTest={0.04} />
      </mesh>
    </>
  );
}
