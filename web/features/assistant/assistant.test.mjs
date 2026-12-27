// node --test features/assistant/assistant.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";

import { IDLE, isEcho, step } from "./callMachine.ts";
import { WavStream } from "./wav.ts";

const LINE = "मार्कस लिखते हैं कि मन पर आपका अधिकार है।";

/** Plays events through and returns where it ends, with everything it asked for. */
function play(events, from = IDLE) {
  const done = [];
  let call = from;
  for (const e of events) {
    const [next, effects] = step(call, typeof e === "string" ? { type: e } : e);
    call = next;
    done.push(...effects.map((f) => (f.do === "ask" ? `ask ${f.text}` : f.do)));
  }
  return { call, done };
}
const partial = (text) => ({ type: "partial", text });
const final = (text) => ({ type: "final", text });
const answered = { type: "answered", text: LINE };
const speaking = ["start", "ready", "speech_start", partial("how"), "speech_end", final("how so?"), answered];

test("a turn goes round and comes back to listening by itself", () => {
  const phases = [];
  let call = IDLE;
  for (const e of [...speaking, "said"]) {
    [call] = step(call, typeof e === "string" ? { type: e } : e);
    phases.push(call.phase);
  }
  assert.deepEqual(phases, ["connecting", "listening", "hearing", "hearing", "hearing", "thinking", "speaking", "listening"]);
});

test("real words stop the voice, and are asked", () => {
  const { call, done } = play([...speaking, "speech_start", partial("but why"), "speech_end", final("but why not?")]);
  assert.deepEqual(done, ["ask how so?", "duck", "stop", "ask but why not?"]);
  assert.equal(call.phase, "thinking");
});

test("a cough only turns the voice down for a moment", () => {
  const { call, done } = play([...speaking, "speech_start", "speech_end", final("")]);
  assert.deepEqual(done, ["ask how so?", "duck", "unduck"]);
  assert.equal(call.phase, "speaking");
});

test("it doesn't answer itself", () => {
  const { call, done } = play([...speaking, "speech_start", partial("मार्कस लिख"), "speech_end", final("मार्कस लिखते हैं कि मन")]);
  assert.deepEqual(done, ["ask how so?", "duck", "unduck"]);
  assert.equal(call.phase, "speaking");
  assert.ok(isEcho("कि मन पर आपका अधि", LINE));
  assert.ok(!isEcho("रुको, मुझे मन की बात नहीं समझी", LINE));
  assert.ok(!isEcho("", LINE));
});

test("going on after a pause makes one question of both halves", () => {
  const { done } = play(["start", "ready", "speech_start", partial("what does he"), final("what does he"), partial("say of"), final("say of death?")]);
  assert.deepEqual(done, ["ask what does he", "abort", "ask what does he say of death?"]);
  const late = play(["start", "ready", final("what does he"), final("say of death?")]);
  assert.deepEqual(late.done, ["ask what does he", "abort", "ask what does he say of death?"]);
  // The second half came to nothing: the first is still owed an answer.
  assert.deepEqual(play(["start", "ready", final("why?"), partial("m"), final("")]).done, ["ask why?", "abort", "ask why?"]);
});

test("a noise that is no word goes back to listening", () => {
  assert.equal(play(["start", "ready", "speech_start", "speech_end"]).call.phase, "listening");
  assert.equal(play(["start", "ready", final("hm"), "nothing"]).call.phase, "listening");
});

test("muted, nothing is heard, but the answer goes on", () => {
  const { call, done } = play([...speaking, "speech_start", "mute", partial("not for you"), final("not for you")]);
  assert.deepEqual(done, ["ask how so?", "duck", "unduck"]);
  assert.deepEqual([call.phase, call.muted], ["speaking", true]);
  assert.equal(play(["start", "ready", "speech_start", partial("to the"), "mute"]).call.phase, "listening");
});

test("a tap hushes it, and the call goes on", () => {
  const { call, done } = play([...speaking, "hush", "said"]);
  assert.deepEqual(done, ["ask how so?", "stop"]);
  assert.equal(call.phase, "listening");
});

test("ending stops everything, and what comes late changes nothing", () => {
  const { call, done } = play([...speaking, "end", answered, final("late"), "said", "speech_start", "ready"]);
  assert.deepEqual(done, ["ask how so?", "abort", "stop", "hangup"]);
  assert.deepEqual(call, IDLE);
});

test("typing works without a call, and over one", () => {
  const typed = { type: "typed", text: " who wrote this? " };
  assert.equal(play([typed, answered, "said"]).call.phase, "idle");
  assert.equal(play([typed, "failed"]).call.phase, "idle");
  assert.deepEqual(play([...speaking, typed]).done, ["ask how so?", "abort", "stop", "ask who wrote this?"]);
});

test("a WAV cut anywhere gives the same samples, whatever sizes its header claims", () => {
  const bytes = new Uint8Array(44 + 2 * 50);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("RIFF\xff\xff\xff\xffWAVEfmt ").slice(0, 4));
  bytes.set(new TextEncoder().encode("WAVEfmt "), 8);
  view.setUint32(16, 16, true);
  view.setUint32(24, 24000, true);
  bytes.set(new TextEncoder().encode("data"), 36);
  view.setUint32(40, 0xffffffff, true);
  for (let i = 0; i < 50; i++) view.setInt16(44 + 2 * i, i * 300 - 7000, true);
  for (const size of [1, 7, 43, 45, 1000]) {
    const wav = new WavStream();
    const got = [];
    for (let i = 0; i < bytes.length; i += size) got.push(...wav.push(bytes.slice(i, i + size)));
    assert.equal(wav.rate, 24000);
    assert.deepEqual(got.map((s) => Math.round(s * 32768)), Array.from({ length: 50 }, (_, i) => i * 300 - 7000));
  }
});

test("an introduction is told only when nobody is speaking or waiting", () => {
  const tell = { type: "tell", text: LINE };
  assert.equal(play([tell]).call.phase, "speaking");
  assert.equal(play([tell, "said"]).call.phase, "idle");
  const live = play(["start", "ready", tell]);
  assert.deepEqual([live.call.phase, live.call.saying], ["speaking", LINE]);
  assert.equal(play([partial("wait, where")], live.call).call.phase, "hearing"); // and it can be spoken over
  for (const before of [["start"], ["start", "ready", "speech_start"], ["start", "ready", final("how?")], speaking]) {
    const { call } = play(before);
    assert.equal(step(call, { type: "tell", text: "other" })[0], call);
  }
});
