// node --test features/uploads/uploads.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";

import { deskFrom, isReady, onDesk, problemOf, stageOf, stepsOf } from "./state.ts";

const STATUS = { book_id: 7, state: "draft", pages_done: 212, n_pages: 200, problem: null, english: true, form: { title: "The Keeper", author: "", genre: "fiction", about: "" } };

test("a draft brings its card to the desk, with nothing ticked for the reader", () => {
  const desk = deskFrom(STATUS);
  assert.deepEqual([desk.at, desk.id, desk.pages, desk.form.title, desk.form.on_shelf, desk.form.audiobook], ["form", 7, 200, "The Keeper", false, false]);
  assert.equal(isReady(desk.form), false);
});

test("what the reader had written before a refresh is still on the card", () => {
  const { form } = deskFrom(STATUS, { author: "Anant Joshi", on_shelf: true });
  assert.deepEqual([form.title, form.author, form.on_shelf], ["The Keeper", "Anant Joshi", true]);
  assert.ok(isReady(form));
});

test("a book the narrator can't read is never ticked for the tablets", () => {
  assert.equal(deskFrom({ ...STATUS, english: false }, { audiobook: true }).form.audiobook, false);
});

test("a card is ready when it has a name, a writer, a genre and a place", () => {
  const full = { title: "T", author: "A", genre: "science", about: "", on_shelf: false, audiobook: true };
  assert.ok(isReady(full));
  for (const missing of [{ title: "  " }, { author: "" }, { genre: "" }, { audiobook: false }]) assert.equal(isReady({ ...full, ...missing }), false);
});

test("whatever goes wrong is said in words, and the desk is free again", () => {
  for (const why of ["not_pdf", "locked", "long_scan", "scans_spent", "interrupted"]) {
    const desk = deskFrom({ ...STATUS, state: "failed", problem: why });
    assert.equal(desk.at, "idle");
    assert.ok(desk.problem.length > 20 && !desk.problem.includes("_"));
  }
  assert.equal(problemOf({ odd: 1 }), problemOf("no such reason"));
});

test("the steps say what is being done", () => {
  assert.deepEqual(stepsOf({ done: 30, pages: 200 }).map((s) => s.status), ["done", "running", "pending"]);
  assert.deepEqual(stepsOf({ done: 200, pages: 200 }).map((s) => s.status), ["done", "done", "running"]);
});

test("the picture and the guide follow the desk", () => {
  const stage = (desk) => stageOf(onDesk(desk));
  assert.equal(stage({ at: "idle" }), "frontdesk");
  assert.equal(stage({ at: "reading", id: 1, done: 0, pages: 9 }), "frontdesk-busy");
  assert.equal(stage(deskFrom(STATUS)), "frontdesk-card");
  assert.equal(stage({ at: "saved", book: { book_id: 3, title: "T", author: "A", genre: "science", n_pages: 9 }, on_shelf: true, audiobook: false }), "frontdesk-saved");
});
