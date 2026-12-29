// node --test features/library3d/scenes/InteriorScene/doors.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";

import { CABINETS } from "../../data/cabinets.ts";
import books from "../../data/books.json" with { type: "json" };
import hall from "../../data/interior.json" with { type: "json" };
import spines from "../../data/spines.json" with { type: "json" };
import { doorAt, doorsOf, LEAF, onLeaf, PULL } from "./doors.ts";

const STEPS = Array.from({ length: 41 }, (_, i) => i / 40);
const front = hall.cabinet.depth / 2;

/** the outline of a leaf with its pulls, which stand near the free edge */
const outline = (leaf, width, open) => [
  ...[0, width].flatMap((a) => [-LEAF / 2, LEAF / 2].map((o) => onLeaf(leaf, open, a, o))),
  ...[-1, 1].map((s) => onLeaf(leaf, open, width - 0.02, s * (LEAF / 2 + PULL))),
];

test("a door never reaches the books, the shelves or the cabinet's front, however far it is open", () => {
  for (const g of CABINETS) {
    const { leaves, width } = doorsOf(g);
    const books = spines[g.id] ? Math.max(...spines[g.id].map((s) => s[4])) : 0.099; // the furthest a book of one's own stands out: ownBooks.ts
    for (const leaf of leaves)
      for (const open of STEPS) {
        const [a, b, c, d, ...pulls] = outline(leaf, width, open);
        for (const p of [a, b, c, d]) assert.ok(p.z > front + 0.012, `${g.id} ${p.z}`);
        for (const p of pulls) assert.ok(p.z > books + 0.1 && p.z > front - 0.012, `${g.id} pull ${p.z}`);
      }
  }
});

test("every leaf keeps to its own half of its bay, so any door may move while any other stands", () => {
  for (const g of CABINETS) {
    const { leaves, width } = doorsOf(g);
    const bay = (g.width - 0.1) / g.bays;
    for (const leaf of leaves) {
      const post = -g.width / 2 + 0.05 + (leaf.door + (leaf.side === 1 ? 0 : 1)) * bay;
      for (const open of STEPS)
        for (const p of outline(leaf, width, open)) {
          const into = (p.x - post) * leaf.side;
          assert.ok(into > 0 && into < bay / 2, `${g.id} door ${leaf.door} at ${open}: ${into}`);
        }
    }
  }
});

test("a click finds the door it lands on", () => {
  for (const g of CABINETS) {
    for (const leaf of doorsOf(g).leaves) assert.equal(doorAt(g, leaf.x + leaf.side * 0.1), leaf.door);
    assert.equal(doorAt(g, -g.width), 0);
    assert.equal(doorAt(g, g.width), g.bays - 1);
  }
});

test("open doors leave the reader room", () => {
  for (const g of CABINETS) assert.ok(doorsOf(g).width < 0.65, g.id);
});

test("every title has a spine of its own, and no title comes twice", () => {
  const all = Object.values(books).flat().map(String);
  assert.equal(new Set(all).size, all.length);
  for (const g of hall.genres) {
    assert.ok(spines[g.id].length >= books[g.id].length, g.id); // the ones left over stay untitled
    assert.equal(new Set(spines[g.id].map(([x, z]) => `${x},${z}`)).size, spines[g.id].length, g.id);
  }
});
