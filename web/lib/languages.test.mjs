import assert from "node:assert/strict";
import test from "node:test";

import { idOf, LANGUAGES, languageOf, MAIN, MORE, NARRATED, scriptOf, tagOf } from "./languages.ts";

test("eleven languages, three with buttons and eight under More", () => {
  assert.equal(LANGUAGES.length, 11);
  assert.deepEqual(MAIN.map((l) => l.name), ["Hindi", "Marathi", "English"]);
  assert.equal(MORE.length, 8);
  assert.deepEqual(new Set(NARRATED), new Set(LANGUAGES));
  assert.equal(NARRATED[0].name, "English");
});

test("what an account keeps leads back to the same language", () => {
  for (const l of LANGUAGES) assert.equal(languageOf(idOf(l.code)), l);
  for (const wrong of [undefined, null, "", "xx", "hi-IN", 3]) assert.equal(languageOf(wrong), undefined);
});

test("each language's own name is known by its script", () => {
  for (const l of LANGUAGES) {
    const expected = { "en-IN": undefined, "mr-IN": "hi" };
    assert.equal(scriptOf(l.label), l.code in expected ? expected[l.code] : tagOf(l.code).slice(0, 2), l.name);
  }
});

test("a danda or an English word before it doesn't make a text Hindi", () => {
  assert.equal(scriptOf("PDF। আমি এখানে।"), "bn");
  assert.equal(scriptOf("Read Book।"), undefined);
});
