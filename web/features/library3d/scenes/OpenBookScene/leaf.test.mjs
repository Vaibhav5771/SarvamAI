// node --test features/library3d/scenes/OpenBookScene/leaf.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";

import { along, closing, heightOver, lying, opening, swellAt, turnFor, turning } from "./leaf.ts";

const WIDTHS = [0.15, 0.19, 0.22];
const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);
const FAT = 0.0002; // finer than the paper

test("a leaf keeps its length however it bends", () => {
  for (const w of WIDTHS)
    for (const t of steps(20)) {
      const p = turning(t, 0.5, w, { swell: 1, turned: 3 });
      const long = p.slice(1).reduce((sum, b, i) => sum + Math.hypot(b.across - p[i].across, b.up - p[i].up), 0);
      assert.ok(Math.abs(long - w) < 1e-9);
    }
});

test("a turning leaf starts as the right page and ends as the left one", () => {
  for (const w of WIDTHS)
    for (const turned of [0, 1, 12]) {
      const lie = { swell: 1, turned };
      assert.deepEqual(turning(0, 0, w, lie), lying("right", w, lie));
      turning(1, 1, w, lie).forEach((p, i) => {
        const q = lying("left", w, { ...lie, turned: turned + 1 })[i];
        assert.ok(Math.hypot(p.across - q.across, p.up - q.up) < 1e-9);
      });
    }
});

test("a turning leaf never passes through the pages on either side", () => {
  for (const w of WIDTHS)
    for (const turned of [0, 1, 12])
      for (const row of [0, 0.5, 1])
        for (const t of steps(60)) {
          const lie = { swell: 1, turned };
          const [left, right] = [lying("left", w, lie), lying("right", w, lie)];
          for (const p of turning(t, row, w, lie)) {
            const under = heightOver(p.across > 0 ? left : right, p.across);
            if (under !== null) assert.ok(p.up >= under - FAT, `${t} ${row}: ${p.up - under} at ${p.across}`);
          }
        }
});

test("a leaf bends: it is never a stiff card on its way", () => {
  for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) {
    const p = turning(t, 0.5, 0.19, { swell: 1, turned: 0 });
    const angles = p.map((q) => q.angle);
    assert.ok(Math.max(...angles) - Math.min(...angles) > 0.35, `${t}: ${Math.max(...angles) - Math.min(...angles)}`);
  }
});

for (const [name, way] of [["opening", opening], ["closing", closing]])
  test(`while ${name}, the cover, the leaf and the pages under it stay apart`, () => {
    for (const w of WIDTHS)
      for (const c of steps(120)) {
        const { cover, leaf } = way(c);
        const angle = cover * Math.PI;
        const lie = { swell: swellAt(cover), turned: 0 };
        for (const row of [0, 1])
          for (const p of turning(leaf, row, w, lie)) {
            const r = Math.hypot(p.across, p.up);
            if (r < 0.006) continue;
            assert.ok(Math.atan2(p.up, -p.across) <= angle + 0.0008 / r + 1e-6, `${name} ${c}: the leaf is through the cover, ${Math.atan2(p.up, -p.across)} > ${angle}`);
          }
        for (const p of lying("right", w, lie)) {
          const r = Math.hypot(p.across, p.up);
          if (r > 0.006) assert.ok(Math.atan2(p.up, -p.across) <= angle + 0.0008 / r + 1e-6, `${name} ${c}: the pages are through the cover`);
        }
      }
  });

test("opening and closing run from shut to open and back", () => {
  assert.deepEqual([opening(0), opening(1)], [{ cover: 0, leaf: 0 }, { cover: 1, leaf: 1 }]);
  assert.deepEqual([closing(0), closing(1)], [{ leaf: 1, cover: 1 }, { leaf: 0, cover: 0 }]);
  assert.equal(along(0.2).at(-1), 0.2);
});

test("a leaf pulled by hand keeps its edge under the finger", () => {
  for (const part of [0.05, 0.2, 0.4, 0.5, 0.7, 0.95]) {
    const edge = turning(turnFor(part), 0.5, 1, { swell: 0, turned: 0 }).at(-1).across;
    assert.ok(Math.abs(edge - (2 * part - 1)) < 0.01, `${part}: ${edge}`);
  }
  assert.ok(turnFor(0) < 0.05 && turnFor(1) > 0.95);
});
