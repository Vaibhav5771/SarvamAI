// node --test features/library3d/scenes/InteriorScene/guide.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";

import hall from "../../data/interior.json" with { type: "json" };
import { bendOver, placeOf, spotOf, WAITING } from "./guide.ts";

const at = (now) => placeOf({ target: null, door: null, book: null, arrived: true, settled: true, ...now });

test("she knows where the reader is, and waits while they walk", () => {
  assert.equal(at({}), "entrance");
  for (const { id } of hall.genres) assert.equal(at({ target: id }), id);
  assert.equal(at({ target: "history", door: 1 }), "door");
  assert.equal(at({ target: "history", door: 1, book: 4 }), "book");
  assert.equal(at({ target: "audiobooks-3" }), "desk");
  assert.deepEqual([at({ target: "frontdesk" }), at({ target: "frontdesk", desk: "frontdesk-card" })], ["frontdesk", "frontdesk-card"]);
  assert.deepEqual([at({ target: "mine" }), at({ target: "mine", empty: true }), at({ target: "mine", door: 0, empty: true })], ["mine", "mine-empty", "mine-empty"]);
  assert.equal(at({ target: "history", arrived: false }), null);
  assert.equal(at({ target: "history", door: 1, settled: false }), null);
});

test("the API is told the cabinet, whatever is open there", () => {
  assert.deepEqual([null, "audiobooks-2", "mystery", "frontdesk", "mine"].map(spotOf), ["entrance", "audiobooks", "mystery", "frontdesk", "mine"]);
});

test("from afar she flies over the cabinets and under the ceiling", () => {
  const { floor, ceiling } = hall.room;
  for (const { at: [x, z] } of hall.genres) {
    const reader = { x, y: floor + 1.2, z: z + 2.5 };
    const top = (WAITING.y + reader.y) / 4 + bendOver(WAITING, reader) / 2;
    if (Math.hypot(x - WAITING.x, z + 2.5 - WAITING.z) >= 3) assert.ok(top > floor + 2.6 + 0.2 && top < ceiling - 0.2, `${top}`);
  }
});

test("at the solar system she is at the solar system", () => {
  assert.equal(at({ target: "solar" }), "solar");
  assert.equal(spotOf("solar"), "solar");
});
