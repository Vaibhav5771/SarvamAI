// node --test features/audiobooks/audiobooks.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";

import { wholeWav } from "../assistant/wav.ts";
import { audiobooks, genresOf } from "./catalogue.ts";
import { Narrator } from "./narrator.ts";
import { keepPlace, partNear, placeOf } from "./recordings.ts";
import { clock, isTime, lengths, locate, startOf, sum } from "./timeline.ts";

const RATE = 1000;
/** A WAV as a stream leaves it: its header says nothing true about its length. */
function wav(seconds) {
  const bytes = new Uint8Array(44 + seconds * RATE * 2);
  const v = new DataView(bytes.buffer);
  const put = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  for (const [at, text] of [[0, "RIFF"], [8, "WAVEfmt "], [36, "data"]]) put(at, text);
  for (const [at, n] of [[4, 0xffffffff], [16, 16], [24, RATE], [28, RATE * 2], [40, 0xffffffff]]) v.setUint32(at, n, true);
  for (const [at, n] of [[20, 1], [22, 1], [32, 2], [34, 16]]) v.setUint16(at, n, true);
  return bytes;
}

test("a streamed WAV gets its true length", async () => {
  const { file, seconds } = wholeWav(wav(3));
  assert.equal(seconds, 3);
  const v = new DataView(await file.arrayBuffer());
  assert.equal(v.getUint32(40, true), 6000);
  assert.equal(v.getUint32(4, true), 6036);
  assert.equal(wholeWav(new Uint8Array(4)), null);
  assert.equal(wholeWav(wav(0)), null);
});

test("unheard clips are guessed by the pace of the heard ones", () => {
  const clips = [{ chars: 100, seconds: 10 }, { chars: 300 }];
  assert.deepEqual(lengths(clips, "en-IN"), [10, 30]);
  assert.ok(Math.abs(sum(lengths([{ chars: 142 }], "en-IN")) - 10) < 1e-9);
});

test("every moment has its clip, and past the end is the end", () => {
  const list = [10, 30, 5];
  assert.deepEqual(locate(list, 0), { clip: 0, offset: 0 });
  assert.deepEqual(locate(list, 10), { clip: 1, offset: 0 });
  assert.deepEqual(locate(list, 41), { clip: 2, offset: 1 });
  assert.equal(locate(list, 99).clip, 2);
  assert.equal(locate([], 5).clip, 0);
  assert.equal(startOf(list, 2), 40);
  assert.deepEqual([clock(0), clock(65.9), clock(3725)], ["0:00", "1:05", "1:02:05"]);
  assert.ok(isTime(20, 2) && !isTime(20, 1));
});

test("any book with text is there, dressed from the hall's shelves", () => {
  const all = audiobooks([
    { book_id: 4, title: "The Prince", n_pages: 211, progress: { last_page: 26, max_page: 30 } },
    { book_id: 9, title: "My own upload", n_pages: 3 },
    { book_id: 10, title: "Nothing in it", n_pages: 0 },
    { book_id: 1, title: "Meditations", n_pages: 291, begins: 23, progress: { last_page: 2, max_page: 2 } }, // only its introduction
  ]);
  assert.deepEqual(all.map((b) => [b.id, b.author, b.genre, b.page]), [[4, "Niccolò Machiavelli", "Business", 26], [9, "", "Your books", null], [1, "Marcus Aurelius", "Philosophy", null]]);
  assert.match(all[0].cloth, /^#[0-9a-f]{6}$/);
  assert.deepEqual(genresOf([...all].reverse()), ["Business", "Philosophy", "Your books"]);
});

test("a reader's own book is there when they asked for it, under the name on its card", () => {
  const own = { own: true, title: "The Prince", author: "Somebody", genre: "history", about: "Mine.", n_pages: 9 };
  const all = audiobooks([{ book_id: 4, title: "The Prince", n_pages: 211 }, { ...own, book_id: 20, audiobook: true }, { ...own, book_id: 21, audiobook: false }]);
  assert.deepEqual(all.map((b) => [b.id, b.author, b.genre, b.about]), [[4, "Niccolò Machiavelli", "Business", undefined], [20, "Somebody", "Your books", "Mine."]]);
});

// ---- the narrator, with a stand-in for the browser's player and for the API

function setUp({ page = {}, refuse = {} } = {}) {
  const made = [];
  const asked = [];
  globalThis.Audio = class {
    paused = true;
    currentTime = 0;
    src = "";
    constructor() {
      made.push(this);
    }
    async play() {
      this.paused = false;
    }
    pause() {
      this.paused = true;
    }
    removeAttribute() {
      this.src = "";
    }
    load() {}
  };
  const freed = [];
  URL.revokeObjectURL = (u) => freed.push(u);
  const views = [];
  const narrator = new Narrator(async (path) => {
    asked.push(path);
    if (refuse[path]) return Response.json({ detail: refuse[path][1] }, { status: refuse[path][0] });
    if (path.startsWith("/books")) return Response.json({ page_no: 5, n_pages: 9, prev: 4, next: 6, next_saved: false, clips: ["a", "b", "c"].map((n) => ({ audio_url: `/audio/${n}`, chars: 200, saved: false })), ...page });
    return new Response(wav(20));
  }, (v) => views.push(v));
  const settle = () => new Promise((r) => setTimeout(r, 15));
  const audio = () => made.at(-1);
  const hear = (at) => {
    audio().currentTime = at;
    audio().ontimeupdate();
  };
  return { narrator, asked, freed, settle, hear, now: () => views.at(-1), audio, sounds: () => asked.filter((p) => p.startsWith("/audio")) };
}

test("only the clip that is needed is asked for, and the next one shortly before its turn", async () => {
  const t = setUp();
  await t.narrator.open(1, 5, "en-IN");
  assert.equal(t.now().status, "playing");
  assert.deepEqual(t.sounds(), ["/audio/a"]);
  t.hear(3);
  assert.deepEqual(t.sounds(), ["/audio/a"], "17 seconds are left");
  t.hear(9);
  t.hear(10);
  assert.deepEqual(t.sounds(), ["/audio/a", "/audio/b"]);
  t.audio().onended();
  await t.settle();
  assert.deepEqual([t.now().status, t.now().at, t.sounds().length], ["playing", 20, 2]);
});

test("a clip that is refused ahead of time is asked for once more, when its turn comes", async () => {
  const t = setUp({ refuse: { "/audio/b": [429, "allowance"] } });
  await t.narrator.open(1, 5, "en-IN");
  for (const at of [9, 10, 11, 12]) {
    t.hear(at);
    await t.settle();
  }
  assert.deepEqual([t.sounds(), t.now().status], [["/audio/a", "/audio/b"], "playing"]);
  t.audio().onended();
  await t.settle();
  assert.deepEqual([t.sounds().length, t.now().status, t.now().trouble], [3, "trouble", "allowance"]);
});

test("at the end of a page it stops, and asks for nothing of the next", async () => {
  const t = setUp({ page: { clips: [{ audio_url: "/audio/a", chars: 9, saved: true }] } });
  await t.narrator.open(1, 5, "en-IN");
  t.audio().onended();
  await t.settle();
  assert.deepEqual([t.now().status, t.now().at, t.asked.length], ["ended", 20, 2]);
  t.narrator.resume(); // after a question asked at the very end, nothing starts over
  await t.settle();
  assert.equal(t.now().status, "ended");
});

test("after a question the book goes on a breath before where it stopped", async () => {
  const t = setUp();
  await t.narrator.open(1, 5, "en-IN");
  t.hear(7);
  t.narrator.pause();
  assert.deepEqual([t.now().status, t.audio().paused], ["paused", true]);
  t.narrator.resume();
  await t.settle();
  assert.deepEqual([t.now().status, t.audio().currentTime, t.sounds().length], ["playing", 5, 1]);
});

test("seeking far makes only the clip it lands in", async () => {
  const t = setUp();
  await t.narrator.open(1, 5, "en-IN");
  t.narrator.seek(45);
  await t.settle();
  assert.deepEqual(t.sounds(), ["/audio/a", "/audio/c"]);
  assert.equal(Math.round(t.now().at), 45);
});

test("paused while the voice was on its way, it stays silent", async () => {
  const t = setUp();
  const opening = t.narrator.open(1, 5, "en-IN");
  t.narrator.pause();
  await opening;
  assert.deepEqual([t.now().status, t.audio().paused], ["paused", true]);
  t.narrator.play();
  await t.settle();
  assert.equal(t.now().status, "playing");
});

test("what went wrong is told apart, and can be tried again", async () => {
  const refuse = { "/audio/b": [429, "allowance"] };
  const t = setUp({ refuse });
  await t.narrator.open(1, 5, "en-IN");
  t.audio().onended();
  await t.settle();
  assert.deepEqual([t.now().status, t.now().trouble], ["trouble", "allowance"]);
  delete refuse["/audio/b"];
  t.narrator.play();
  await t.settle();
  assert.deepEqual([t.now().status, t.now().at], ["playing", 20]);

  const gone = setUp({ refuse: { "/books/1/narration/5?lang=en-IN": [402, "x"] } });
  await gone.narrator.open(1, 5, "en-IN");
  assert.equal(gone.now().trouble, "credit");
});

test("closing it is silence at once, for what is still on its way too", async () => {
  const t = setUp();
  await t.narrator.open(1, 5, "en-IN");
  t.hear(10); // the next clip is on its way
  const audio = t.audio();
  t.narrator.close();
  await t.settle();
  assert.deepEqual([audio.paused, audio.src, t.now().status], [true, "", "idle"]);
  assert.equal(t.freed.length, 2);
  await t.narrator.open(1, 5, "en-IN"); // and they can sit down again
  assert.equal(t.now().status, "playing");
});

const PARTS = [1, 2, 3].map((n) => ({ title: `Chapter ${n}`, seconds: 600, url: `https://archive.org/download/book/${n}.mp3` }));

test("a recording comes from archive.org alone, and its parts follow each other", async () => {
  const t = setUp();
  await t.narrator.openRecording(1, async () => PARTS, 2, 90);
  assert.deepEqual([t.now().status, t.now().at, t.now().total, t.now().page.part], ["playing", 90, 600, "Chapter 2"]);
  assert.deepEqual([t.audio().src, t.audio().currentTime, t.asked], [PARTS[1].url, 90, []], "nothing is asked of our server");
  assert.deepEqual([t.now().page.prev, t.now().page.next, t.now().page.next_saved], [1, 3, true]);
  t.narrator.seek(300);
  await t.settle();
  assert.equal(t.audio().currentTime, 300);
  const heard = t.audio();
  t.hear(500);
  assert.equal(t.audio(), heard);
  t.hear(560);
  assert.deepEqual([t.audio() === heard, t.audio().src], [false, PARTS[2].url], "the next part is fetched a little before its turn");
  heard.onended();
  assert.equal(t.now().status, "ended");
  await t.narrator.openRecording(1, async () => PARTS, 9);
  assert.deepEqual([t.now().page.page_no, t.now().page.next, t.now().at], [3, null, 0], "past the last part is the last part");
});

test("from a page, the recording begins at the part about as far into the book", async () => {
  const parts = [100, 300, 600].map((seconds, i) => ({ ...PARTS[i], seconds }));
  assert.deepEqual([-1, 0, 0.09, 0.11, 0.41, 1, 2].map((share) => partNear(parts, share)), [1, 1, 1, 2, 3, 3, 3]);
  const t = setUp();
  await t.narrator.openRecording(1, async () => parts, (all) => partNear(all, 0.2));
  assert.equal(t.now().page.page_no, 2);
});

test("a recording that can't be reached can be tried again", async () => {
  const t = setUp();
  let away = true;
  const parts = async () => {
    if (away) throw new Error("away");
    return PARTS;
  };
  await t.narrator.openRecording(1, parts, 2);
  assert.deepEqual([t.now().status, t.now().trouble], ["trouble", "lost"]);
  away = false;
  t.narrator.retry();
  await t.settle();
  assert.deepEqual([t.now().status, t.now().page.page_no], ["playing", 2]);
});

test("the place in each recording is kept, and nonsense is the beginning", () => {
  const kept = {};
  globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => void (kept[k] = v) };
  assert.deepEqual(placeOf(4), { part: 1, at: 0 });
  keepPlace(4, { part: 12, at: 85 });
  keepPlace(7, { part: 2, at: 0 });
  assert.deepEqual([placeOf(4), placeOf(7)], [{ part: 12, at: 85 }, { part: 2, at: 0 }]);
  for (const k in kept) kept[k] = "{not json";
  assert.deepEqual(placeOf(4), { part: 1, at: 0 });
  delete globalThis.localStorage;
});

test("the API's own author comes before the spine's, and a recording is known", () => {
  const [emma] = audiobooks([{ book_id: 3, title: "Emma", n_pages: 696, author: "Jane Austen", recorded: true }]);
  assert.deepEqual([emma.author, emma.genre, emma.recorded], ["Jane Austen", "Fiction", true]);
});

test("what is being read is known at once, and a recording's part is never taken for a page", async () => {
  const { narrator, now, settle } = setUp();
  assert.equal(narrator.reading, null);
  const parts = async () => [{ title: "One", seconds: 60, url: "https://archive.org/1.mp3" }, { title: "Two", seconds: 60, url: "https://archive.org/2.mp3" }];
  void narrator.openRecording(1, parts, 2);
  assert.deepEqual(narrator.reading, { page: 2, lang: "en-IN", recorded: true });
  await settle();
  assert.equal(now().page.part, "Two");
  void narrator.open(1, 0, "ta-IN"); // another language, chosen halfway
  assert.deepEqual(narrator.reading, { page: 0, lang: "ta-IN", recorded: false });
  assert.equal(now().page, null);
  await settle();
  assert.equal(narrator.reading.page, 5); // where the book turned out to begin
});
