import * as THREE from "three";

import hall from "../../data/interior.json" with { type: "json" };
import { join, lit } from "../AudiobookScene/models";
import { longitude } from "./planets";

const R = hall.solar.radius;
export const TOP = 0.75; // metres from the floor, as high as the reading tables beside it

/** A round table on one black stem, in metres from the floor; the glass in it is drawn by `glass` in planetLook.ts. */
export function table() {
  const turned = (points: [number, number][], smooth: number) => {
    const outline = smooth ? new THREE.CatmullRomCurve3(points.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, "centripetal").getPoints(smooth) : points.map(([r, y]) => new THREE.Vector3(r, y, 0));
    return new THREE.LatheGeometry(outline.map((p) => new THREE.Vector2(Math.max(0.0001, p.x), Math.max(0, p.y))), 144);
  };
  const stem = turned([[0.0001, 0], [0.33, 0], [0.338, 0.006], [0.33, 0.02], [0.24, 0.034], [0.13, 0.07], [0.085, 0.16], [0.07, 0.34], [0.08, 0.52], [0.13, 0.63], [0.25, 0.69], [0.4, 0.712], [0.0001, 0.713]], 260);
  const edge = turned([[0.0001, 0.71], [R - 0.06, 0.71], [R - 0.012, 0.722], [R - 0.001, 0.734], [R, 0.744], [R - 0.004, TOP], [R - 0.016, TOP + 0.0012], [R - 0.018, TOP - 0.0006]], 0);
  const ring = (r: number, thick: number, y: number) => new THREE.TorusGeometry(r, thick, 16, 200).rotateX(Math.PI / 2).translate(0, y, 0);
  return {
    black: join([lit(stem, 1.3, 0.05), lit(edge, 1.1)]),
    metal: join([lit(ring(R - 0.001, 0.0022, 0.7425), 1.2)]),
    light: join([ring(R - 0.0175, 0.0016, TOP + 0.0006), ring(0.336, 0.0018, 0.013)].map((g) => g.toNonIndexed())),
    glass: new THREE.CircleGeometry(R - 0.0185, 144).rotateX(-Math.PI / 2).translate(0, TOP - 0.0002, 0),
  };
}

/** Where the Earth stands, seen from the Sun, on the first of a month. */
export const monthAt = (month: number) => longitude("earth", (Date.UTC(2001, month, 1) - Date.UTC(2000, 0, 1, 12)) / 864e5);
