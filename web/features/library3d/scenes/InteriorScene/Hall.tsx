"use client";

import { useMemo } from "react";
import { type Material, Mesh } from "three";

import hall from "../../data/interior.json" with { type: "json" };
import { type InteriorTextures, useInteriorModel } from "./assets";
import { dress, hallLooks, signMaterial } from "./looks";
import { SignText } from "./SignText";

const { room } = hall;
const BLACK = signMaterial(0.02, 0.02, 0.021);
const PIECES = ["Room", "RoomTrim"]; // not "RoomBooks": the plain shelf they stood on is the reader's own cabinet now

/** The lobby behind the doors: walls, desk, lamps and reading tables, everything but the genre cabinets. */
export function Hall({ textures }: { textures: InteriorTextures }) {
  const { nodes } = useInteriorModel();
  const pieces = useMemo(() => {
    const looks = hallLooks(textures);
    return PIECES.map((name) => {
      const piece = nodes[name].clone(true);
      // The boards of that shelf are the only white in the trim.
      if (name === "RoomTrim") for (const o of [...piece.children]) if (o instanceof Mesh && (o.material as Material).name === "white") o.removeFromParent();
      return dress(piece, looks);
    });
  }, [nodes, textures]);
  return (
    <>
      {pieces.map((p) => (
        <primitive key={p.name} object={p} />
      ))}
      {/* the library's name in black on the white wall, over the desk */}
      <SignText text="Smriti" width={2} height={0.62} position={[0, room.floor + 2.65, room.z[0] + 0.02]} material={BLACK} />
    </>
  );
}
