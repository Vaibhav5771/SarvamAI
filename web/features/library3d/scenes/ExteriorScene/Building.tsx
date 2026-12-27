"use client";

import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";

import { bakedMaterial, glassMaterial } from "../../materials/baked";
import { lampMaterial } from "../InteriorScene/looks";
import { MODEL_URL, type ExteriorTextures } from "./assets";

const indoors = (look: Pick<Parameters<typeof bakedMaterial>[0], "color" | "light">) => bakedMaterial({ ...look, roughness: 0.95, mirrors: false });

/* Surface looks by the material names set in tools/library-model/exterior.py.
   Colours are linear multipliers, the same numbers the bake used. */
function materials(t: ExteriorTextures): Record<string, THREE.Material> {
  const light = t.lightBuilding;
  const lamp = new THREE.MeshBasicMaterial();
  lamp.color.setRGB(2.3, 1.35, 0.6); // any brighter and the warmth burns out to white
  return {
    brick: bakedMaterial({ map: t.brick, normalMap: t.brickN, color: [0.68, 0.64, 0.62], roughness: 0.9, light, relief: 0.9, drift: 0.3 }),
    stone: bakedMaterial({ map: t.stone, color: [1.45, 1.42, 1.38], roughness: 0.85, light, drift: 0.12 }),
    frame: bakedMaterial({ map: t.frame, color: [1.35, 1.36, 1.38], roughness: 0.75, light, drift: 0.12 }),
    terrace: bakedMaterial({ map: t.terrace, color: [1.25, 1.2, 1.14], roughness: 0.55, light, drift: 0.2 }),
    paving: bakedMaterial({ map: t.paving, normalMap: t.pavingN, color: [1.15, 1.1, 1.04], roughness: 0.6, light: t.lightPaving, relief: 0.8, drift: 0.3 }),
    grass: bakedMaterial({ map: t.grass, color: [0.42, 0.52, 0.27], roughness: 1, light: t.lightLawn, drift: 0.7 }),
    soffit: bakedMaterial({ color: [0.42, 0.235, 0.115], roughness: 0.5, light }),
    soil: bakedMaterial({ color: [0.06, 0.042, 0.03], roughness: 1, light }),
    "wood:vertex": bakedMaterial({ color: [0.27, 0.135, 0.062], roughness: 0.5, light: "vertex" }),
    metal: bakedMaterial({ color: [0.05, 0.046, 0.043], roughness: 0.38, metalness: 0.3, light: "vertex" }),
    steel: bakedMaterial({ color: [0.62, 0.58, 0.52], roughness: 0.28, metalness: 0.55, light: "vertex" }),
    blind: bakedMaterial({ color: [0.78, 0.78, 0.77], roughness: 0.95, light: "vertex" }),
    sign: bakedMaterial({ color: [0.8, 0.76, 0.68], roughness: 0.35, metalness: 0.3, light: "vertex" }),
    books: bakedMaterial({ color: "white", roughness: 0.75, light: "vertex" }), // their colour is baked in
    lamp,
    // the rooms behind the windows, in the lobby's black and white (InteriorScene/looks.ts)
    white: indoors({ color: [0.78, 0.78, 0.77], light }),
    "white:vertex": indoors({ color: [0.78, 0.78, 0.77], light: "vertex" }),
    "black:vertex": indoors({ color: [0.02, 0.02, 0.021], light: "vertex" }),
    "fabric:vertex": indoors({ color: [0.075, 0.076, 0.08], light: "vertex" }),
    ceiling: indoors({ color: [0.22, 0.22, 0.22], light }),
    tile: indoors({ color: [0.225, 0.225, 0.225], light }),
    led: lampMaterial(),
    glass: glassMaterial(t.skyAll),
  };
}

/** The library itself. The door leaves are the nodes `DoorLeft` and `DoorRight`,
    closed here, with their origins on the hinges for the scene that opens them. */
export function Building({ textures }: { textures: ExteriorTextures }) {
  const { scene } = useGLTF(MODEL_URL, false, true);
  const model = useMemo(() => {
    const looks = materials(textures);
    const copy = scene.clone(true);
    copy.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const name = (o.material as THREE.Material).name;
      o.material = (o.geometry.hasAttribute("color") && looks[`${name}:vertex`]) || looks[name] || o.material;
      if (name === "glass") o.renderOrder = 2;
    });
    return copy;
  }, [scene, textures]);
  return <primitive object={model} />;
}
