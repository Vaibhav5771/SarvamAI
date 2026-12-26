import * as THREE from "three";

import hall from "../../data/interior.json" with { type: "json" };
import { bakedMaterial, floorShadow, paneMaterial, type Room } from "../../materials/baked";
import type { InteriorTextures } from "./assets";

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
  const wood = { color: [0.27, 0.135, 0.062] as [number, number, number], roughness: 0.5 };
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
    title: new THREE.MeshBasicMaterial({ color: "#b9a88e", transparent: true, depthWrite: false }),
    sign: signMaterial(1.05, 0.92, 0.74),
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
