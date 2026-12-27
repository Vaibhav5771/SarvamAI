// node --test features/library3d/scenes/FrontDeskScene/frontDesk.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";
import { Euler, PerspectiveCamera, Vector2, Vector3 } from "three";

import { CLEARANCE, clearanceAt, entranceSpot, lens, viewingSpot, walkBetween } from "../../CameraController/hall.ts";
import { CABINETS } from "../../data/cabinets.ts";
import hall from "../../data/interior.json" with { type: "json" };
import { boxOf, DESK_TOP, layoutOf, placed, STANDS } from "./frontDesk.ts";

const SCREENS = [[390, 844], [768, 1024], [1024, 768], [1280, 640], [1440, 810], [2560, 1080]];

test("the reader can walk to the desk from anywhere, and stands clear of it", () => {
  const spot = new Vector2(STANDS.x, STANDS.z);
  assert.ok(clearanceAt(spot) >= CLEARANCE);
  for (const from of [entranceSpot(), ...CABINETS.map((g) => viewingSpot(g, 1.78))])
    for (const [a, b] of [[from, spot], [spot, from]]) for (const p of walkBetween(a, b).getPoints(60)) assert.ok(clearanceAt(p) >= CLEARANCE, `${p.x},${p.y}`);
});

test("everything stands on the desk, not in it or past it", () => {
  for (const [w, h] of SCREENS)
    for (const filling of [false, true])
      for (const [name, panel] of Object.entries(layoutOf(w / h, filling))) {
        if (!panel) continue;
        const { at, height, width } = placed(panel, w / h);
        assert.ok(at[1] - (height / 2) * Math.cos(STANDS.tilt) > DESK_TOP + 0.02, `${name} is in the desk (${w}x${h})`);
        assert.ok(at[2] > hall.desk.z[0] + 0.1 && at[2] < hall.desk.z[1] - 0.05, `${name} at ${at[2]} (${w}x${h})`);
        assert.ok(Math.abs(at[0]) + width / 2 < hall.desk.x[1], `${name} hangs over the side (${w}x${h})`);
      }
});

test("what the page lays over the screen and the card is exactly where the picture has them", () => {
  for (const [w, h] of SCREENS) {
    const camera = new PerspectiveCamera(lens(w / h), w / h, 0.1, 100);
    camera.position.set(STANDS.x, STANDS.y, STANDS.z);
    camera.rotation.set(STANDS.tilt, 0, 0, "YXZ");
    camera.updateMatrixWorld();
    for (const panel of Object.values(layoutOf(w / h))) {
      if (!panel) continue;
      const { at, width, height } = placed(panel, w / h);
      const box = boxOf(panel, w, h);
      for (const [u, v] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
        const p = new Vector3((u * width) / 2, (v * height) / 2, 0).applyEuler(new Euler(STANDS.tilt, 0, 0)).add(new Vector3(...at)).project(camera);
        assert.ok(Math.abs(((p.x + 1) / 2) * w - (box.left + ((u + 1) / 2) * box.width)) < 0.5);
        assert.ok(Math.abs(((1 - p.y) / 2) * h - (box.top + ((1 - v) / 2) * box.height)) < 0.5);
      }
    }
  }
});

test("on a wide screen book, computer and card lie side by side and in view", () => {
  for (const [w, h] of SCREENS.filter(([w, h]) => w > h)) {
    const { book, screen, card } = layoutOf(w / h);
    assert.ok(book.x - book.width / 2 > 0.02 && card.x + card.width / 2 < 0.98);
    assert.ok(book.x + book.width / 2 < screen.x - screen.width / 2 + 0.01, `book over the screen (${w}x${h})`);
    assert.ok(screen.x + screen.width / 2 < card.x - card.width / 2 + 0.01, `card over the screen (${w}x${h})`);
    assert.ok(card.width * w > 250, `the card is ${card.width * w} pixels wide (${w}x${h})`);
  }
});
