"use client";

import { useExteriorTextures } from "./assets";
import { Building } from "./Building";
import { Landscape } from "./Landscape";
import { Sky } from "./Sky";

/** Scene 1: the library at golden hour, door closed. Needs only a canvas and a camera around it. */
export function ExteriorScene({ detail = "high" }: { detail?: "high" | "low" }) {
  const textures = useExteriorTextures();
  return (
    <>
      <fog attach="fog" args={["#a08a86", 48, 260]} />
      <Sky textures={textures} />
      <Building textures={textures} />
      <Landscape detail={detail} textures={textures} />
    </>
  );
}
