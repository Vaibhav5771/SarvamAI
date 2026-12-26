// node --test features/library3d/scenes/AudiobookScene/desk.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";
import { Euler, PerspectiveCamera, Vector2, Vector3 } from "three";

import { CLEARANCE, clearanceAt, entranceSpot, viewingSpot, walkBetween } from "../../CameraController/hall.ts";
import hall from "../../data/interior.json" with { type: "json" };
import { deskSpot, headphonesPose, HUNG, seatedEye, sittingDown, standingEye, tabletPose, TOP, wearing } from "./desk.ts";
import { screenIn, tabletSize } from "./screen.ts";

const SCREENS = [[390, 844], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [2560, 1080]];
const cameraAt = (e, w, h) => {
  const c = new PerspectiveCamera(e.fov, w / h, 0.02, 400);
  c.position.set(e.x, e.y, e.z);
  c.quaternion.setFromEuler(new Euler(e.pitch, e.yaw, 0, "YXZ"));
  c.updateMatrixWorld();
  return c;
};

test("the desk can be reached from every place in the hall, and left again", () => {
  const spots = [entranceSpot(), ...hall.genres.map((g) => viewingSpot(g, 1.78))];
  for (const spot of spots)
    for (const walk of [walkBetween(spot, deskSpot()), walkBetween(deskSpot(), spot)])
      for (const p of walk.getPoints(80)) assert.ok(clearanceAt(p) >= CLEARANCE - 1e-3, `${p.x},${p.y}`);
});

test("the seated reader sees the screen exactly where the page lays its controls", () => {
  for (const [w, h] of SCREENS) {
    const camera = cameraAt(seatedEye(w, h), w, h);
    const size = tabletSize(w / h);
    const want = screenIn(w, h);
    for (const [sx, sy] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
      const p = new Vector3((sx * size.width) / 2, (sy * size.height) / 2, 0).applyQuaternion(tabletPose.quaternion).add(tabletPose.position).project(camera);
      assert.ok(Math.abs((p.x * w) / 2 - (sx * want.width) / 2) < 0.5 && Math.abs((p.y * h) / 2 - (sy * want.height) / 2) < 0.5, `${w}x${h}`);
    }
    assert.ok(want.width <= w && want.height <= h);
  }
});

test("sitting down starts and ends where it should, and passes between the chairs", () => {
  const [from, to] = [standingEye(1.6), seatedEye(1440, 900)];
  assert.deepEqual(sittingDown(from, to, 0), from);
  const end = sittingDown(from, to, 1);
  for (const k of ["x", "y", "z", "pitch", "fov"]) assert.ok(Math.abs(end[k] - to[k]) < 1e-9, k);
  // Chairs stand 0.55 m either side of the table's middle, 0.44 m wide, their backs 0.2 m behind their middle.
  const middle = (hall.tables[0].z[0] + hall.tables[0].z[1]) / 2;
  const back = hall.tables[0].x[1] - 0.42 - 0.66 - 0.23;
  for (let s = 0; s <= 1; s += 0.01) {
    const p = sittingDown(from, to, s);
    if (Math.abs(p.x - back) < 0.12) assert.ok(Math.abs(p.z - middle) < 0.33, `at ${p.x},${p.z} through a chair`);
  }
});

test("the desk's things stand on the table and clear of its lamp", () => {
  const { x, z } = hall.tables[0];
  for (const { position: p } of [tabletPose, headphonesPose]) assert.ok(p.x > x[1] - 0.84 + 0.05 && p.x < x[1] - 0.1 && p.z > z[0] + 0.1 && p.z < z[1], `${p.x},${p.z}`);
  assert.ok(headphonesPose.position.z + 0.1 < (z[0] + z[1]) / 2 - 0.45, "under the lamp");
  assert.ok(new Vector2(tabletPose.position.x - headphonesPose.position.x, tabletPose.position.z - headphonesPose.position.z).length() > 0.3);
});

test("the headphones never dip into the table, and go over the head out of sight", () => {
  for (const [w, h] of SCREENS) {
    const eye = seatedEye(w, h);
    const camera = cameraAt(eye, w, h);
    assert.ok(wearing(0, eye).position.distanceTo(HUNG) < 1e-9);
    let last = null;
    for (let t = 0; t <= 1.0001; t += 0.01) {
      const { position, quaternion, stretch } = wearing(Math.min(1, t), eye);
      assert.ok(position.y > TOP + 0.05, `${t}`);
      if (last) assert.ok(last.distanceTo(position) < 0.06, `it jumps at ${t}`);
      last = position;
      // Near the eye a cup must be outside the picture, or its inside would be seen.
      for (const side of [-1, 1])
        for (const z of [-0.045, 0, 0.045]) {
          const cup = new Vector3(side * 0.06 * stretch, 0, z).applyQuaternion(quaternion).add(position); // the inside of the cushion
          const ahead = -cup.clone().applyMatrix4(camera.matrixWorldInverse).z;
          if (ahead > 0 && ahead < 0.025) assert.ok(Math.abs(cup.project(camera).x) > 1, `${w}x${h} at ${t.toFixed(2)}`);
        }
    }
  }
});
