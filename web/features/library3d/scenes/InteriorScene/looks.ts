import * as THREE from "three";

import hall from "../../data/interior.json" with { type: "json" };
import { bakedMaterial, floorShadow, paneMaterial, type Room } from "../../materials/baked";
import type { DeskLook } from "../AudiobookScene/screen";
import type { InteriorTextures } from "./assets";
import { clothTile, paperTile } from "./bookModel";

const { x, z, floor, ceiling } = hall.room;
/** The hall as a box, and where tools/library-model/interior.py stood to photograph it ("around"). */
const room: Room = {
  min: new THREE.Vector3(x[0], floor, z[0]),
  max: new THREE.Vector3(x[1], ceiling, z[1]),
  balance: new THREE.Vector3(...hall.balance),
  eye: new THREE.Vector3(hall.middle.x, floor + 1.9, hall.middle.z),
};

/* Surface looks by the material names set in interior.py. Colours are linear multipliers, the
   same numbers the bake used. "x:vertex" is for pieces that carry their light on the corners. */
function maker(t: InteriorTextures) {
  /** `shine` holds back how much of the bright room a surface mirrors. */
  const make = ({ shine = 1, ...look }: Partial<Parameters<typeof bakedMaterial>[0]> & { roughness: number; shine?: number }) => {
    const vertex = look.light === "vertex";
    const m = bakedMaterial({ light: t.light, max: vertex ? hall.vertexMax : hall.lightMax, room, ...look });
    m.envMap = t.around; // the hall reflects itself, not the evening sky outside
    m.envMapIntensity = hall.roomViewMax * shine;
    return m;
  };
  const white = { color: [0.78, 0.78, 0.77] as [number, number, number], roughness: 0.32 }; // satin laminate
  const black = { color: [0.02, 0.02, 0.021] as [number, number, number], roughness: 0.6, shine: 0.4 }; // matte laminate
  return { make, white, black, metal: { color: [0.03, 0.03, 0.031] as [number, number, number], roughness: 0.45, metalness: 0.2, shine: 0.5 } };
}

/** The room itself: black and white laminate, stone tiles and rugs, under a slatted ceiling, seen through the doors since scene 1. */
export function hallLooks(t: InteriorTextures): Record<string, THREE.Material> {
  const { make, white, black, metal } = maker(t);
  return {
    floor: make({ map: t.floor, normalMap: t.floorN, color: [1.5, 1.5, 1.5], roughness: 0.32, drift: 0.06 }),
    white: make(white),
    "white:vertex": make({ ...white, light: "vertex" }),
    black: make(black),
    "black:vertex": make({ ...black, light: "vertex" }),
    plaster: make({ color: [0.76, 0.76, 0.75], roughness: 0.95 }),
    rug: make({ map: t.rug, roughness: 0.95, shine: 0.2 }),
    hem: make({ color: [0.352, 0.332, 0.301], roughness: 0.95, shine: 0.2 }),
    "hem:vertex": make({ color: [0.352, 0.332, 0.301], roughness: 0.95, shine: 0.2, light: "vertex" }),
    ceiling: make({ color: [0.22, 0.22, 0.22], roughness: 0.95, shine: 0.4 }),
    dark: make({ color: [0.022, 0.022, 0.023], roughness: 0.8, shine: 0.4 }),
    "dark:vertex": make({ color: [0.022, 0.022, 0.023], roughness: 0.8, light: "vertex" }),
    "metal:vertex": make({ ...metal, light: "vertex" }),
    "fabric:vertex": make({ color: [0.075, 0.076, 0.08], roughness: 0.95, light: "vertex" }),
    "books:vertex": make({ color: "white", roughness: 0.75, light: "vertex" }), // their colour is baked in
    "lamp:vertex": lampMaterial(),
    "line:vertex": lampMaterial(1.65, 1.18, 0.95), // the ceiling's lines of light: peach, as the evening light on the lawn outside
  };
}

const foil = () => new THREE.MeshBasicMaterial({ color: "#b9a88e", transparent: true, depthWrite: false });

let tiles: { cloth: THREE.Texture; paper: THREE.Texture } | null = null;

/** The looks of a book out of its row. They are its own, so the cabinet behind it can dim without it. */
export function bookLooks(t: InteriorTextures) {
  const { make } = maker(t);
  tiles ??= { cloth: clothTile(), paper: paperTile() };
  // the tints give back what the tiles take
  const cloth = make({ map: tiles.cloth, color: [1.18, 1.18, 1.18], roughness: 0.72, light: "vertex" });
  const paper = make({ map: tiles.paper, color: [1.33, 1.33, 1.33], roughness: 0.95, light: "vertex" });
  const [spine, cover] = [foil(), foil()];
  const plain = [cloth, paper, spine, cover].map((m) => ({ m, color: m.color.clone() }));
  return {
    cloth, paper, spine, cover,
    /** Turn its lamps up or down; `stamped` is how far the print on its cover shows. */
    set(level: number, stamped: number) {
      for (const { m, color } of plain) m.color.copy(color).multiplyScalar(level);
      cover.opacity = stamped;
    },
    /** The sheet all the titles of its cabinet are painted on. */
    share(sheet: THREE.Texture | null) {
      if (!spine.map) spine.needsUpdate = true;
      spine.map = sheet;
    },
    stamp(sheet: THREE.Texture) {
      if (!cover.map) cover.needsUpdate = true;
      cover.map = sheet;
    },
  };
}

/** The looks of one cabinet: its own copies, so it can brighten or dim alone, and its own painted back. */
export function cabinetLooks(t: InteriorTextures, back: string) {
  const { make, white, metal } = maker(t);
  return {
    white: make(white),
    "white:vertex": make({ ...white, light: "vertex" }),
    dark: make({ color: [0.022, 0.022, 0.023], roughness: 0.8 }),
    metal: make(metal),
    accent: make({ color: back, roughness: 0.8 }),
    "accent:vertex": make({ color: back, roughness: 0.8, light: "vertex" }), // the reader's own cabinet, whose back is made in the page
    "books:vertex": make({ color: "white", roughness: 0.75, light: "vertex" }),
    "lamp:vertex": lampMaterial(),
    door: make({ ...metal, light: "vertex" }),
    pane: paneMaterial(t.around, hall.roomViewMax, room),
    shadow: floorShadow(),
    title: foil(),
    sign: signMaterial(1, 0.99, 0.96),
  };
}

/** What stands on the listening desk: made in the page, so its light is painted on its corners (AudiobookScene/models.ts). */
export function deskLooks(t: InteriorTextures, { tablet, frame, shell, leather, metal }: DeskLook) {
  const { make, black } = maker(t);
  return {
    black: make({ ...black, light: "vertex" }),
    tablet: make({ color: tablet, roughness: 0.36, metalness: 0.25, light: "vertex" }),
    frame: make({ color: frame, roughness: 0.3, light: "vertex" }),
    shell: make({ color: shell, roughness: 0.42, metalness: 0.1, light: "vertex" }),
    leather: make({ color: leather, roughness: 0.7, light: "vertex" }),
    brass: make({ color: metal, roughness: 0.28, metalness: 0.75, light: "vertex" }),
    dark: make({ color: [0.014, 0.013, 0.012], roughness: 0.3, light: "vertex" }),
  };
}

/** The computer, the block a book stands on and the card on the front desk. */
export function deskThings(t: InteriorTextures) {
  const { make, black } = maker(t);
  return {
    black: make({ ...black, roughness: 0.4, light: "vertex" }),
    metal: make({ color: [0.33, 0.36, 0.41], roughness: 0.34, metalness: 0.7, light: "vertex" }),
    brick: make({ color: [0.24, 0.045, 0.02], roughness: 0.6, light: "vertex" }), // --brick, linear
  };
}

/** The stand Smriti waits over, made in the page too. */
export function guideLooks(t: InteriorTextures) {
  const { make, black } = maker(t);
  return {
    black: make({ ...black, roughness: 0.34, shine: 0.8, light: "vertex" }),
    metal: make({ color: [0.5, 0.5, 0.52], roughness: 0.2, metalness: 0.9, light: "vertex" }),
  };
}

/** Lettering in one plain colour; SignText brings the letters. */
export function signMaterial(r: number, g: number, b: number) {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  m.color.setRGB(r, g, b);
  return m;
}

/** A lamp's shining face, in the bake's neutral white unless told otherwise. */
export function lampMaterial(r = 2.1, g = 2, b = 1.86) {
  const lamp = new THREE.MeshBasicMaterial();
  lamp.color.setRGB(r, g, b);
  return lamp;
}

/** Swap the names the model carries for the looks above. */
export function dress(object: THREE.Object3D, looks: Record<string, THREE.Material>) {
  object.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const name = (o.material as THREE.Material).name;
    o.material = (o.geometry.hasAttribute("color") && looks[`${name}:vertex`]) || looks[name] || o.material;
  });
  return object;
}
