import * as THREE from "three";

import hall from "../../data/interior.json" with { type: "json" };
import { bakedMaterial, floorShadow, paneMaterial, type Room } from "../../materials/baked";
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
  const make = (look: Partial<Parameters<typeof bakedMaterial>[0]> & { roughness: number }) => {
    const vertex = look.light === "vertex";
    const m = bakedMaterial({ light: t.light, max: vertex ? hall.vertexMax : hall.lightMax, room, ...look });
    m.envMap = t.around; // the hall reflects itself, not the evening sky outside
    m.envMapIntensity = hall.roomViewMax;
    return m;
  };
  const walnut = { map: t.walnut, color: [1.06, 0.94, 0.76] as [number, number, number], roughness: 0.5 };
  return { make, walnut, metal: { color: [0.05, 0.046, 0.043] as [number, number, number], roughness: 0.38, metalness: 0.3 } };
}

/** The room itself. The finishes are the lobby's, seen through the doors since scene 1. */
export function hallLooks(t: InteriorTextures): Record<string, THREE.Material> {
  const { make, walnut, metal } = maker(t);
  // The bake knew it as one plain colour, which is this photograph's average (interior.py): near the listening desk its grain is seen.
  const wood = { ...walnut, roughness: 0.46 };
  return {
    floor: make({ map: t.floor, normalMap: t.floorN, color: [1.39, 1.65, 2.06], roughness: 0.35, drift: 0.12 }),
    walnut: make(walnut),
    "walnut:vertex": make({ ...walnut, light: "vertex" }),
    plaster: make({ color: [0.74, 0.69, 0.62], roughness: 0.95 }),
    wood: make(wood),
    "wood:vertex": make({ ...wood, light: "vertex" }),
    "dark:vertex": make({ color: [0.045, 0.04, 0.036], roughness: 0.8, light: "vertex" }),
    "metal:vertex": make({ ...metal, light: "vertex" }),
    "fabric:vertex": make({ color: [0.2, 0.13, 0.085], roughness: 0.95, light: "vertex" }),
    "books:vertex": make({ color: "white", roughness: 0.75, light: "vertex" }), // their colour is baked in
    "lamp:vertex": lampMaterial(),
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
  const { make, walnut, metal } = maker(t);
  return {
    walnut: make(walnut),
    "walnut:vertex": make({ ...walnut, light: "vertex" }),
    dark: make({ color: [0.045, 0.04, 0.036], roughness: 0.8 }),
    metal: make(metal),
    accent: make({ color: back, roughness: 0.8 }),
    "books:vertex": make({ color: "white", roughness: 0.75, light: "vertex" }),
    "lamp:vertex": lampMaterial(),
    door: make({ ...metal, light: "vertex" }),
    pane: paneMaterial(t.around, hall.roomViewMax, room),
    shadow: floorShadow(),
    title: foil(),
    sign: signMaterial(1.05, 0.92, 0.74),
  };
}

/** What stands on the listening desk: made in the page, so its light is painted on its corners (AudiobookScene/models.ts). */
export function deskLooks(t: InteriorTextures) {
  const { make, walnut } = maker(t);
  return {
    walnut: make({ ...walnut, light: "vertex" }),
    shell: make({ color: [0.05, 0.043, 0.038], roughness: 0.42, metalness: 0.1, light: "vertex" }),
    leather: make({ color: [0.34, 0.17, 0.085], roughness: 0.7, light: "vertex" }),
    brass: make({ color: [0.62, 0.44, 0.2], roughness: 0.28, metalness: 0.75, light: "vertex" }),
    dark: make({ color: [0.014, 0.013, 0.012], roughness: 0.3, light: "vertex" }),
  };
}

/** Lettering in one plain colour; SignText brings the letters. */
export function signMaterial(r: number, g: number, b: number) {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  m.color.setRGB(r, g, b);
  return m;
}

function lampMaterial() {
  const lamp = new THREE.MeshBasicMaterial();
  lamp.color.setRGB(2.6, 1.7, 0.95); // the cream of the shades seen from outside in scene 1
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
