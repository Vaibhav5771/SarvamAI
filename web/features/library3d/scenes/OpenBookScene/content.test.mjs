// node --test features/library3d/scenes/OpenBookScene/content.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";

import { paginate, setLines, wrap } from "./typeset.ts";

const measure = (t) => [...t].length * 10; // every letter 10 wide

test("lines fit, and no word is lost", () => {
  const text = "The mass of men lead lives of quiet desperation. What is called resignation is confirmed desperation.";
  const lines = wrap(text, 200, measure, 40);
  assert.equal(lines.join(" "), text);
  assert.ok(measure(lines[0]) <= 160 && lines.every((l) => measure(l) <= 200));
});

test("a word longer than a line, or a script without spaces, is broken and not lost", () => {
  const word = "孫子曰兵者國之大事死生之地存亡之道不可不察也故經之以五事";
  const lines = wrap(`a ${word} b`, 100, measure);
  assert.equal(lines.join("").replace(/[ ab]/g, ""), word);
  assert.ok(lines.every((l) => measure(l) <= 100));
});

test("headings are centred, paragraphs after the first are indented, marks of emphasis are gone", () => {
  const lines = setLines("CHAPTER I\n\nIt _was_ so.\n\nAnd so--it is.", 400, measure, 40);
  assert.deepEqual(lines, [{ text: "CHAPTER I", head: true }, { text: "" }, { text: "It was so.", last: true }, { text: "And so—it is.", first: true, last: true }]);
  assert.equal(setLines("Go on.", 400, measure, 40, true)[0].first, true);
});

test("pages keep every line in order, and none ends with a heading", () => {
  const text = Array.from({ length: 30 }, (_, i) => (i % 5 ? `Line number ${i} of the text runs on for a while.` : `PART ${i}`)).join("\n\n");
  const lines = setLines(text, 220, measure, 40);
  const pages = paginate(lines, 6, 9);
  assert.deepEqual(pages.flat().filter((l) => l.text), lines.filter((l) => l.text));
  pages.forEach((p, i) => {
    assert.ok(p.length <= (i ? 9 : 6));
    if (i < pages.length - 1) assert.ok(!p.at(-1).head && p.at(-1).text);
  });
});

test("more text later leaves the pages before it as they were", () => {
  const words = (n) => Array.from({ length: n }, (_, i) => `Paragraph ${i} says something of its own, and then it stops.`).join("\n\n");
  const [some, all] = [20, 40].map((n) => paginate(setLines(words(n), 300, measure, 40), 10));
  assert.deepEqual(all.slice(0, some.length - 1), some.slice(0, -1));
});
