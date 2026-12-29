import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { opening } from "./opening.ts";

beforeEach(() => {
  opening.forget();
  opening.expect(["a", "b", "c", "d"]);
});

test("each file counts once, and strangers don't count", () => {
  assert.equal(opening.percent(), 0);
  opening.arrived("a");
  opening.arrived("a");
  opening.arrived("portrait");
  assert.equal(opening.percent(), 25);
});

test("it stops at 99 until the hall is drawn", () => {
  for (const f of ["a", "b", "c", "d"]) opening.arrived(f);
  assert.equal(opening.percent(), 99);
});

test("nothing is known before the scene's own code has come", () => {
  opening.expect([]);
  assert.equal(opening.percent(), 0);
});

test("a failure starts it again, and listeners hear of every change", () => {
  let heard = 0;
  const stop = opening.subscribe(() => heard++);
  opening.arrived("a");
  opening.arrived("a");
  opening.forget();
  assert.equal(heard, 2);
  assert.equal(opening.percent(), 0);
  stop();
  opening.arrived("a");
  assert.equal(heard, 2);
});
