// node --test features/library3d/CameraController/hall.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";
import { MathUtils, Vector2 } from "three";

import { CABINETS } from "../data/cabinets.ts";
import hall from "../data/interior.json" with { type: "json" };
import { doorsOf } from "../scenes/InteriorScene/doors.ts";
import { CLEARANCE, clearanceAt, doorSpot, entranceSpot, headingTo, lens, openingOf, shortWay, solarSpot, viewingSpot, walkBetween } from "./hall.ts";

const SCREENS = [0.46, 0.75, 1, 1.33, 1.78, 2.4];

const doors = (g, aspect) => Array.from({ length: g.bays }, (_, i) => doorSpot(g, i, aspect));

test("genres are eight, distinct and complete", () => {
  assert.equal(hall.genres.length, 8);
  assert.equal(new Set(hall.genres.map((g) => g.id)).size, 8);
});

test("every walk keeps clear of shelves and walls, on every screen shape", () => {
  for (const aspect of SCREENS) {
    const spots = [entranceSpot(), ...CABINETS.flatMap((g) => [viewingSpot(g, aspect), ...doors(g, aspect)])];
    for (const from of spots)
      for (const to of spots)
        for (const p of walkBetween(from, to).getPoints(60)) assert.ok(clearanceAt(p) >= CLEARANCE, `${p.x},${p.y} is ${clearanceAt(p).toFixed(2)} m from something`);
  }
});

test("a walk interrupted anywhere can still reach any cabinet", () => {
  const spots = [entranceSpot(), ...CABINETS.map((g) => viewingSpot(g, 1.78))];
  for (const from of spots)
    for (const to of spots)
      for (const here of walkBetween(from, to).getPoints(6))
        for (const next of spots) for (const p of walkBetween(here, next).getPoints(12)) assert.ok(clearanceAt(p) >= CLEARANCE - 1e-3, `${p.x},${p.y}`);
});

test("the solar system is reached from everywhere, and nobody walks through its table", () => {
  const { spot } = solarSpot();
  assert.ok(clearanceAt(spot) >= CLEARANCE);
  for (const from of [entranceSpot(), ...CABINETS.map((g) => viewingSpot(g, 1.78))])
    for (const path of [walkBetween(from, spot), walkBetween(spot, from)]) for (const p of path.getPoints(60)) assert.ok(clearanceAt(p) >= CLEARANCE - 1e-3, `${p.x},${p.y}`);
});

test("a cabinet is seen whole on a wide screen", () => {
  for (const g of CABINETS) {
    const away = viewingSpot(g, 1.78).distanceTo(new Vector2(...g.at)) - hall.cabinet.depth / 2;
    assert.ok(Math.tan(MathUtils.degToRad(lens(1.78) / 2)) * 1.78 * away >= g.width / 2, g.id);
  }
});

test("the reader ends up facing the cabinet squarely", () => {
  for (const aspect of SCREENS)
    for (const g of CABINETS) assert.ok(Math.abs(headingTo(viewingSpot(g, aspect), ...g.at) - MathUtils.degToRad(g.facing)) < 0.02, `${g.id} at ${aspect}`);
});

test("turning takes the short way", () => {
  assert.ok(Math.abs(shortWay(3, -3) - (2 * Math.PI - 3)) < 1e-9);
  assert.ok(Math.abs(shortWay(0.2, -0.3) + 0.3) < 1e-9);
});

test("before an open door the reader sees all of its opening, and stands clear of the leaves", () => {
  for (const aspect of SCREENS)
    for (const g of CABINETS)
      doors(g, aspect).forEach((spot, i) => {
        const { x, width } = openingOf(g, i);
        const away = spot.y - g.at[1] - hall.cabinet.depth / 2; // every cabinet faces the doors
        assert.ok(Math.abs(spot.x - g.at[0] - x) < 1e-6);
        assert.ok(away - doorsOf(g).width > 0.75, `${g.id} ${i} at ${aspect}: ${away}`);
        if (away > hall.cabinet.reading - 0.03) assert.ok(Math.tan(MathUtils.degToRad(lens(aspect) / 2)) * aspect * away >= width / 2 - 0.03, `${g.id} at ${aspect}`);
      });
});
