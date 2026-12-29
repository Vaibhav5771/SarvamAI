import assert from "node:assert/strict";
import test from "node:test";

import { womansVoice } from "./deviceSpeech.ts";

const voice = (name, lang) => ({ name, lang });
const pick = (voices, ...chain) => womansVoice(voices, chain)?.voice.name ?? null;

const DAVID = voice("Microsoft David - English (United States)", "en-US");
const ZIRA = voice("Microsoft Zira - English (United States)", "en-US");
const RAVI = voice("Microsoft Ravi - English (India)", "en-IN");
const HEERA = voice("Microsoft Heera - English (India)", "en-IN");
const HEMANT = voice("Microsoft Hemant - Hindi (India)", "hi-IN");
const KALPANA = voice("Microsoft Kalpana - Hindi (India)", "hi-IN");

test("the woman is chosen though the man is listed first", () => {
  assert.equal(pick([DAVID, ZIRA], "en-IN"), ZIRA.name);
  assert.equal(pick([RAVI, HEERA], "en-IN"), HEERA.name);
  assert.equal(pick([HEMANT, KALPANA], "hi-IN", "en-IN"), KALPANA.name);
});

test("a woman of another country comes before a man of this one", () => {
  assert.equal(pick([RAVI, DAVID, ZIRA], "en-IN"), ZIRA.name);
});

test("one's own country comes first among women", () => {
  assert.equal(pick([ZIRA, HEERA], "en-IN"), HEERA.name);
});

test("'female' is not taken for 'male'", () => {
  assert.equal(pick([voice("Google UK English Male", "en-GB"), voice("Google UK English Female", "en-GB")], "en-IN"), "Google UK English Female");
});

test("Edge's newer voices are known too", () => {
  const edge = (who) => voice(`Microsoft ${who} Online (Natural) - English`, "en-US");
  assert.equal(pick([edge("AndrewMultilingual"), edge("Aarav"), edge("EmmaMultilingual")], "en-IN"), edge("EmmaMultilingual").name);
  assert.equal(pick([edge("AndrewMultilingual"), edge("Aarav")], "en-IN"), null);
  assert.equal(pick([edge("Prabhat"), edge("NeerjaExpressive")], "en-IN"), edge("NeerjaExpressive").name);
});

test("a name that says nothing will do, a man never does", () => {
  assert.equal(pick([HEMANT, voice("Hindi India", "hi_IN")], "hi-IN"), "Hindi India");
  assert.equal(pick([HEMANT, DAVID, RAVI], "hi-IN", "en-IN"), null);
  assert.equal(pick([], "ta-IN"), null);
});

test("the next language is tried where only a man speaks the first", () => {
  assert.deepEqual(womansVoice([HEMANT, HEERA], ["mr-IN", "hi-IN", "en-IN"]), { voice: HEERA, lang: "en-IN" });
});
