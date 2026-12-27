import * as THREE from "three";

import { join, lit, plate } from "../AudiobookScene/models";
import type { Panel } from "./frontDesk";
import { DESK_TOP, placed, STANDS } from "./frontDesk";

const BEZEL = 0.009;
const DEEP = 0.016;
/** The way everything on the desk leans: square to the reader's eyes. */
export const LEANS = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), STANDS.tilt);

/** A slab with round corners whose front is at z = 0. */
const slab = (w: number, h: number, round: number, deep: number) =>
  new THREE.ExtrudeGeometry(plate(w, h, round), { depth: deep - 0.002, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -deep + 0.001 - 0.0008);

/** From the back of a leaning thing down to a flat foot on the desk; in the hall's own metres. */
function stand(at: THREE.Vector3, reach: number, foot: [number, number], thick: number) {
  const back = new THREE.Vector3(0, 0, -reach).applyQuaternion(LEANS).add(at);
  const z = back.z - 0.03;
  const high = back.y - DESK_TOP;
  const neck = new THREE.BoxGeometry(thick, high, 0.012).translate(back.x, DESK_TOP + high / 2, z);
  const arm = new THREE.BoxGeometry(thick, 0.05, 0.05).translate(back.x, back.y - 0.01, back.z - 0.027);
  const base = new THREE.ExtrudeGeometry(plate(foot[0], foot[1], 0.02), { depth: 0.006, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 3, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(back.x, DESK_TOP + 0.0015, z + foot[1] * 0.22);
  return { shape: join([lit(neck, 1.1), lit(arm, 1), lit(base, 1.4)]), foot: new THREE.Vector3(back.x, DESK_TOP + 0.0012, z + foot[1] * 0.22) };
}

/** The desk's computer: a thin black screen on a foot, with a keyboard before it. */
export function computer(panel: Panel, aspect: number) {
  const { at, width, height } = placed(panel, aspect);
  const middle = new THREE.Vector3(...at);
  const body = slab(width + 2 * BEZEL, height + 2 * BEZEL, 0.014, DEEP);
  const screen = new THREE.ShapeGeometry(plate(width, height, width * 0.016), 10);
  const { position, uv } = screen.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  const keys: THREE.BufferGeometry[] = [];
  const [w, d] = [0.33, 0.115];
  for (let r = 0; r < 5; r++) {
    const wide = r === 0 ? [0.03, 0.03, 0.03, 0.14, 0.03, 0.03] : Array<number>(13).fill(0.0213);
    let x = -w / 2 + 0.008;
    for (const k of wide) {
      keys.push(new THREE.BoxGeometry(k, 0.003, 0.0165).translate(x + k / 2, 0.0095, d / 2 - 0.0165 - r * 0.0205));
      x += k + 0.0025;
    }
  }
  const board = new THREE.ExtrudeGeometry(plate(w, d, 0.008), { depth: 0.006, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  return { middle, width, height, body: lit(body, 0.7), screen, stand: stand(middle, DEEP, [0.24, 0.17], 0.05), board: lit(board, 1.5), keys: join(keys.map((k) => lit(k, 0.8))) };
}

/** What a book is shown on: a slim black block, as the desk is. `height` is the book's, `at` its middle. */
export function plinth(at: THREE.Vector3, width: number, height: number) {
  const foot = new THREE.Vector3(0, -height / 2, 0).applyQuaternion(LEANS).add(at);
  const [w, d, tall] = [width * 0.8, 0.065, foot.y - 0.003 - DESK_TOP];
  const block = new THREE.ExtrudeGeometry(plate(w, d, 0.006), { depth: tall - 0.003, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 3, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(foot.x, DESK_TOP + 0.0015, foot.z - 0.012);
  return { block: lit(block, 1.5, 0.03), foot: new THREE.Vector3(foot.x, DESK_TOP + 0.0012, foot.z - 0.012) };
}

/** The thickness behind the card; the page lays the card itself over its front. */
export function cardStand(panel: Panel, aspect: number) {
  const { at, width, height } = placed(panel, aspect);
  const middle = new THREE.Vector3(...at);
  return { middle, width, height, card: lit(slab(width - 0.004, height - 0.004, width * 0.07, 0.006), 1.2), stand: stand(middle, 0.006, [0.22, 0.14], 0.03) };
}
