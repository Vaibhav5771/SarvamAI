// node --test features/library3d/scenes/AudiobookScene/desk.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";
import { Euler, PerspectiveCamera, Vector2, Vector3 } from "three";

import { CLEARANCE, clearanceAt, entranceSpot, viewingSpot, walkBetween } from "../../CameraController/hall.ts";
import hall from "../../data/interior.json" with { type: "json" };
import { PLACES, seatedEye, sittingDown, standingEye, TOP, wearing } from "./desk.ts";
import { DESKS, deskOf, screenIn, tabletSize } from "./screen.ts";

const SCREENS = [[390, 844], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [2560, 1080]];
const cameraAt = (e, w, h) => {
  const c = new PerspectiveCamera(e.fov, w / h, 0.02, 400);
  c.position.set(e.x, e.y, e.z);
  c.quaternion.setFromEuler(new Euler(e.pitch, e.yaw, 0, "YXZ"));
  c.updateMatrixWorld();
  return c;
};

const every = (run) => PLACES.forEach((place, i) => run(place, DESKS[i].name));

test("there is a place for every desk, and each is told from the genres", () => {
  assert.equal(PLACES.length, DESKS.length);
  assert.equal(new Set(DESKS.map((d) => d.id)).size, DESKS.length);
  assert.deepEqual([deskOf(DESKS[2].id), deskOf("history"), deskOf(null)], [2, null, null]);
});

test("every desk can be reached from every place in the hall, and left again", () => {
  const spots = [entranceSpot(), ...hall.genres.map((g) => viewingSpot(g, 1.78)), ...PLACES.map((p) => p.spot)];
  every((place, name) => {
    for (const spot of spots)
      for (const walk of [walkBetween(spot, place.spot), walkBetween(place.spot, spot)])
        for (const p of walk.getPoints(80)) assert.ok(clearanceAt(p) >= CLEARANCE - 1e-3, `${name}: ${p.x},${p.y}`);
  });
});

test("the seated reader sees the screen exactly where the page lays its controls", () => {
  every((place, name) => {
    for (const [w, h] of SCREENS) {
      const camera = cameraAt(seatedEye(place, w, h), w, h);
      const size = tabletSize(w / h);
      const want = screenIn(w, h);
      for (const [sx, sy] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const p = new Vector3((sx * size.width) / 2, (sy * size.height) / 2, 0).applyQuaternion(place.tablet.quaternion).add(place.tablet.position).project(camera);
        assert.ok(Math.abs((p.x * w) / 2 - (sx * want.width) / 2) < 0.5 && Math.abs((p.y * h) / 2 - (sy * want.height) / 2) < 0.5, `${name} ${w}x${h}`);
      }
      assert.ok(want.width <= w && want.height <= h);
    }
  });
});

test("the screen can be read from where the reader stands", () => {
  every((place, name) => {
    const eye = standingEye(place, 1.6);
    const to = new Vector3(eye.x, eye.y, eye.z).sub(place.tablet.position).normalize();
    assert.ok(new Vector3(0, 0, 1).applyQuaternion(place.tablet.quaternion).dot(to) > 0.52, name);
  });
});

test("sitting down starts and ends where it should, and passes no chair, table or wall", () => {
  every((place, name) => {
    const [from, to] = [standingEye(place, 1.6), seatedEye(place, 1440, 900)];
    assert.deepEqual(sittingDown(place, from, to, 0), from);
    const end = sittingDown(place, from, to, 1);
    for (const k of ["x", "y", "z", "pitch", "fov"]) assert.ok(Math.abs(end[k] - to[k]) < 1e-9, `${name} ${k}`);
    // Chairs stand 0.55 m either side of the table's middle, 0.44 m wide, their backs 0.2 m behind their middle.
    const back = place.table.x[1] - 0.42 - 0.66 - 0.23;
    let last = from;
    for (let s = 0; s <= 1; s += 0.01) {
      const p = sittingDown(place, from, to, s);
      if (Math.abs(p.x - back) < 0.12) for (const chair of [-0.55, 0.55]) assert.ok(Math.abs(p.z - place.middle - chair) > 0.24, `${name}: at ${p.x},${p.z} through a chair`);
      if (p.x > place.table.x[1] - 0.84) assert.ok(p.y > TOP + 0.2, `${name}: into the table`);
      assert.ok(Math.hypot(p.x - last.x, p.z - last.z) < 0.05, `${name}: it jumps`);
      last = p;
    }
  });
});

test("each desk's things stand on its table and clear of its lamp", () => {
  every((place, name) => {
    const { x, z } = place.table;
    const [tablet, stand] = [place.tablet.position, place.headphones.position];
    for (const p of [tablet, stand]) assert.ok(p.x > x[1] - 0.84 + 0.05 && p.x < x[1] - 0.1 && p.z > z[0] + 0.1 && p.z < z[1] - 0.1, `${name}: ${p.x},${p.z}`);
    assert.ok(Math.abs(stand.z - place.middle) - 0.1 > 0.45, `${name}: under the lamp`);
    assert.ok(new Vector2(tablet.x - stand.x, tablet.z - stand.z).length() > 0.3);
  });
});

test("the headphones never dip into the table, and go over the head out of sight", () => {
  every((place, name) => {
    for (const [w, h] of SCREENS) {
      const eye = seatedEye(place, w, h);
      const camera = cameraAt(eye, w, h);
      assert.ok(wearing(place, 0, eye).position.distanceTo(place.hung) < 1e-9);
      let last = null;
      for (let t = 0; t <= 1.0001; t += 0.01) {
        const { position, quaternion, stretch } = wearing(place, Math.min(1, t), eye);
        assert.ok(position.y > TOP + 0.05, `${name} ${t}`);
        if (last) assert.ok(last.distanceTo(position) < 0.06, `${name}: it jumps at ${t}`);
        last = position;
        // Near the eye a cup must be outside the picture, or its inside would be seen.
        for (const side of [-1, 1])
          for (const z of [-0.045, 0, 0.045]) {
            const cup = new Vector3(side * 0.06 * stretch, 0, z).applyQuaternion(quaternion).add(position); // the inside of the cushion
            const ahead = -cup.clone().applyMatrix4(camera.matrixWorldInverse).z;
            if (ahead > 0 && ahead < 0.025) assert.ok(Math.abs(cup.project(camera).x) > 1, `${name} ${w}x${h} at ${t.toFixed(2)}`);
          }
      }
    }
  });
});

test("the headphones go round the tablet, never through it", () => {
  // their cups, and the band from one to the other
  const outline = [-1, 1].flatMap((s) => [-0.05, 0, 0.05].map((y) => [s * 0.1, y])).concat(Array.from({ length: 13 }, (_, i) => [0.1 * Math.cos((Math.PI * i) / 12), 0.028 + 0.142 * Math.sin((Math.PI * i) / 12)]));
  every((place, name) => {
    for (const [w, h] of SCREENS) {
      const { width, height } = tabletSize(w / h);
      const eye = seatedEye(place, w, h);
      const back = place.tablet.quaternion.clone().invert();
      let before = null;
      for (let t = 0; t <= 1.0001; t += 0.005) {
        const { position, quaternion, stretch } = wearing(place, Math.min(1, t), eye);
        const now = outline.map(([x, y]) => new Vector3(x * stretch, y, 0).applyQuaternion(quaternion).add(position).sub(place.tablet.position).applyQuaternion(back));
        now.forEach((p, i) => {
          const crossed = Math.abs(p.z) < 0.015 || (before && before[i].z * p.z < 0);
          if (crossed) assert.ok(Math.abs(p.x) > width / 2 + 0.012 || Math.abs(p.y) > height / 2 + 0.012, `${name} ${w}x${h} at ${t.toFixed(2)}: ${p.x.toFixed(2)},${p.y.toFixed(2)}`);
        });
        before = now;
      }
    }
  });
});
