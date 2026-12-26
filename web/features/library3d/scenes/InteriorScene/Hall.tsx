"use client";

import { useMemo } from "react";

import hall from "../../data/interior.json" with { type: "json" };
import { type InteriorTextures, useInteriorModel } from "./assets";
import { dress, hallLooks, signMaterial } from "./looks";
import { SignText } from "./SignText";

const { room } = hall;
const BRONZE = signMaterial(0.09, 0.055, 0.035);
const PIECES = ["Room", "RoomTrim", "RoomBooks"];

/** The lobby behind the doors: walls, desk, lamps and reading tables, everything but the genre cabinets. */
export function Hall({ textures }: { textures: InteriorTextures }) {
  const { nodes } = useInteriorModel();
  const pieces = useMemo(() => {
    const looks = hallLooks(textures);
    return PIECES.map((name) => dress(nodes[name].clone(true), looks));
  }, [nodes, textures]);
  return (
    <>
      {pieces.map((p) => (
        <primitive key={p.name} object={p} />
      ))}
      {/* the library's name in dark bronze on the cream wall, over the desk */}
      <SignText text="Smriti" width={2} height={0.62} position={[0, room.floor + 2.65, room.z[0] + 0.02]} material={BRONZE} />
    </>
  );
}
