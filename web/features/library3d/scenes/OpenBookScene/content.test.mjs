// node --test features/library3d/scenes/OpenBookScene/content.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";

import { frontPages, markOf, printedAt, startsAt, textPages, withMarks, wordsOf } from "./bookPages.ts";
import { letters, paginate, setLines, wrap } from "./typeset.ts";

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

const front = (more) => frontPages({ title: "Emma", author: "Austen", genre: "Fiction", ...more }, 900, measure);

test("a summary is printed with its date, and says who wrote it", () => {
  const [, facts, about] = front({ summary: "A young woman arranges the lives of others.", published: "1815", textless: true, opening: "Emma Woodhouse, handsome." });
  assert.deepEqual(facts.rows, [["Genre", "Fiction"], ["Dates from", "1815"]]);
  assert.deepEqual(about.rows, [["Full text", "Not in Smriti yet"], ["Summary by", "Sarvam AI"]]);
  assert.equal(about.quote, false);
  assert.match(wordsOf(about), /^About This Book\. A young woman .* Summary by: Sarvam AI\.$/);
});

test("without a summary the book speaks for itself, and nothing unknown is named", () => {
  const [, facts, about] = front({ opening: "Emma Woodhouse, handsome." });
  assert.deepEqual([facts.rows, about.rows, about.quote], [[["Genre", "Fiction"]], [], true]);
  assert.match(wordsOf(front({ missing: "Being written…" })[2]), /Being written…/);
});

test("however long the summary, the pages after it stay where they are", () => {
  const long = "This sentence goes on about the book for some while. ".repeat(60);
  for (const more of [{}, { missing: "Being written…" }, { summary: "Short." }, { summary: long }, { opening: long }]) assert.equal(front(more).length, 3);
  assert.match(front({ summary: long })[2].lines.at(-1).text, /…$/);
});

test("a quote is lit on the very words it stands in, through every change setting makes", () => {
  const raw = "He said _this_: be calm--and be\nstrong, for the\r\nnight is long.\n\nTHE END OF IT\n\nBe calm, he said.";
  const quote = "and be\nstrong, for the\r\nnight";
  const at = raw.indexOf(quote);
  const pages = textPages({}, [{ page_no: 7, text: "Other words first." }, { page_no: 8, text: raw }], false, 400, measure);
  const lit = withMarks(pages, [markOf(8, raw, at, at + quote.length, true)]);
  const words = lit.flatMap((p) =>
    p.lines.flatMap((l) => {
      let n = l.at;
      return l.text.split(" ").filter((w) => {
        const from = n;
        n += letters(w);
        return p.marks?.some((m) => m.no === l.no && n > m.from && from < m.to);
      });
    }),
  );
  assert.deepEqual(words, ["calm—and", "be", "strong,", "for", "the", "night"]);
});

test("only the pages with a quote are printed again", () => {
  const stored = Array.from({ length: 12 }, (_, i) => ({ page_no: i + 1, text: "word ".repeat(150) }));
  const pages = textPages({}, stored, false, 400, measure);
  const lit = withMarks(pages, [markOf(5, stored[4].text, 0, 20, true)]);
  const changed = lit.filter((p, i) => p !== pages[i]);
  assert.ok(changed.length >= 1 && changed.length <= 2);
  assert.equal(withMarks(pages, []), pages);
});

test("a book opens where it begins, after its contents", () => {
  const stored = Array.from({ length: 9 }, (_, i) => ({ page_no: i + 1, text: "word ".repeat(300) }));
  const pages = [...frontPages({ title: "T" }, 400, measure), ...textPages({}, stored, false, 400, measure)];
  assert.equal(startsAt(pages, 1), printedAt(pages, 0));
  const at = startsAt(pages, 4);
  assert.ok(pages[at].lines.some((l) => l.no === 4) && !pages[at - 1].lines.some((l) => l.no === 4), "the first printed page with any of it");
  assert.equal(startsAt(pages, 99), printedAt(pages, 0), "not here yet: the first page");
});

test("a bookmark leads back to the same page, time after time", () => {
  const stored = Array.from({ length: 30 }, (_, i) => ({ page_no: i + 1, text: "word ".repeat(40 + ((i * 37) % 150)) }));
  const pages = [...frontPages({ title: "T" }, 400, measure), ...textPages({}, stored, false, 400, measure)];
  assert.equal(printedAt(pages, 0), 3); // never opened: the first page of the text
  for (let no = 1; no <= 30; no++) {
    const at = printedAt(pages, no);
    assert.ok(at >= 3 && pages[at].lines[0].no <= no);
    assert.equal(printedAt(pages, pages[at].lines[0].no), at);
  }
});
