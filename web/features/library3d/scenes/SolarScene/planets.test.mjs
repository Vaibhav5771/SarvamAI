// node --test features/library3d/scenes/SolarScene/planets.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";

import { BODIES, dateOf, dayAt, dayOf, daysOf, longitude, placeOf, PLANETS, REACH, RINGS, shiftOf, SIZE, venusBetween } from "./planets.ts";
import { paceName, Solar, WISHES } from "./solar.ts";

const wide = (b) => SIZE[b] * (b === "saturn" ? RINGS.to : 1);
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const day = (y, m, d, h = 12) => dayOf(new Date(Date.UTC(y, m - 1, d, h)));

test("the Sun has all its eight planets, and the Earth its Moon", () => {
  assert.deepEqual(BODIES, ["sun", "mercury", "venus", "earth", "moon", "mars", "jupiter", "saturn", "uranus", "neptune"]);
  assert.equal(PLANETS.length, 8);
});

test("no two ever touch", () => {
  for (let d = -40000; d < 60000; d += 7) {
    const at = BODIES.map((b) => placeOf(b, d));
    for (let i = 0; i < at.length; i++) {
      assert.ok(Math.hypot(at[i].x, at[i].z) + wide(BODIES[i]) <= REACH, `${BODIES[i]} goes too far`);
      for (let j = 0; j < i; j++) assert.ok(apart(at[i], at[j]) > wide(BODIES[i]) + wide(BODIES[j]), `${BODIES[i]} and ${BODIES[j]} on day ${d}`);
    }
  }
});

test("Venus stands before the Sun on the days it really did: 8 June 2004 and 6 June 2012", () => {
  assert.ok(Math.abs(venusBetween(day(2004, 6, 1)) - day(2004, 6, 8, 8)) < 0.5);
  assert.ok(Math.abs(venusBetween(day(2012, 6, 1)) - day(2012, 6, 6, 1)) < 0.5);
});

test("on real dates the planets stand where they really stood", () => {
  const degrees = (a, b) => Math.abs(((((a - b) * 180) / Math.PI + 540) % 360 + 360) % 360 - 180);
  // Jupiter and Saturn met in the sky on 21 December 2020; Mars stood opposite the Sun on 13 October 2020 and 16 January 2025.
  const seen = (b, d) => {
    const au = { earth: 1, jupiter: 5.09, saturn: 9.99 };
    const [p, e] = [longitude(b, d), longitude("earth", d)];
    return Math.atan2(au[b] * Math.sin(p) - 0.984 * Math.sin(e), au[b] * Math.cos(p) - 0.984 * Math.cos(e));
  };
  assert.ok(degrees(seen("jupiter", day(2020, 12, 21)), seen("saturn", day(2020, 12, 21))) < 1);
  for (const d of [day(2020, 10, 13), day(2025, 1, 16)]) assert.ok(degrees(longitude("mars", d), longitude("earth", d)) < 1.5);
  // Neptune stood opposite the Sun on 21 September 2024, Uranus on 17 November 2024.
  for (const [b, d] of [["neptune", day(2024, 9, 21)], ["uranus", day(2024, 11, 17)]]) assert.ok(degrees(longitude(b, d), longitude("earth", d)) < 1.5, b);
  // New moon and eclipse of the Sun on 8 April 2024, full moon and eclipse on 14 March 2025.
  assert.ok(degrees(longitude("moon", day(2024, 4, 8, 18)), longitude("earth", day(2024, 4, 8, 18)) + Math.PI) < 3);
  assert.ok(degrees(longitude("moon", day(2025, 3, 14, 7)), longitude("earth", day(2025, 3, 14, 7))) < 3);
});

test("a planet led along its way takes the day with it, forwards and back", () => {
  for (const body of BODIES) {
    if (body === "moon" || body === "sun") continue;
    for (const by of [0.04, -0.06]) {
      const { x, z } = placeOf(body, 9000 + daysOf(body) * by);
      const found = placeOf(body, dayAt(body, 9000, x, z));
      assert.ok(Math.hypot(found.x - x, found.z - z) < 4e-4, `${body}, ${by}`);
    }
  }
});

test("a near star shifts to one side in January and to the other in July, less the farther it is, and at last not at all", () => {
  const [january, july] = [day(2027, 1, 4), day(2027, 7, 5)];
  const swing = (far) => Math.abs(shiftOf(january, far) - shiftOf(july, far));
  assert.ok(shiftOf(january, 0) * shiftOf(july, 0) < 0);
  for (let far = 0; far < 0.85; far += 0.1) assert.ok(swing(far) > swing(far + 0.1));
  assert.ok(swing(1) < 1e-9 && swing(0.12) > 0.06 && Math.abs(shiftOf(january, 0)) < 0.075);
});

const run = (solar, seconds) => {
  for (let i = 0; i < seconds * 60; i++) solar.tick(1 / 60);
};

test("it begins today, and a date is gone to and stays", () => {
  const solar = new Solar(new Date(Date.UTC(2026, 11, 29, 12)));
  assert.equal(dateOf(solar.day).toISOString().slice(0, 10), "2026-12-29");
  solar.wish("date:1998-03-05");
  run(solar, 4);
  assert.equal(dateOf(solar.day).toISOString().slice(0, 10), "1998-03-05");
  assert.ok(!solar.going);
  solar.wish("date:nonsense");
  run(solar, 1);
  assert.equal(dateOf(solar.day).toISOString().slice(0, 10), "1998-03-05");
});

test("time runs both ways, stops, and stays within its centuries", () => {
  const solar = new Solar();
  const at = solar.day;
  solar.wish("backwards");
  run(solar, 1);
  assert.ok(solar.day < at);
  solar.wish("stop");
  const there = solar.day;
  run(solar, 1);
  assert.equal(solar.day, there);
  solar.setPace(4);
  run(solar, 600);
  assert.ok(!solar.going && dateOf(solar.day).getUTCFullYear() === 2200);
});

test("after Venus or the star, time goes on where it was", () => {
  for (const what of ["transit", "star"]) {
    const solar = new Solar(new Date(Date.UTC(2020, 1, 1)));
    const at = solar.day;
    solar.wish(what);
    run(solar, 9);
    assert.ok(Math.abs(solar.day - at) > 30);
    solar.wish("near:mars");
    assert.equal(solar.day, at);
  }
});

test("everything Smriti can be asked for does something, from anywhere, and nothing breaks", () => {
  let seed = 5;
  const solar = new Solar();
  for (let i = 0; i < 600; i++) {
    seed = (seed * 16807) % 2147483647;
    solar.wish(WISHES[seed % WISHES.length]);
    run(solar, 0.2);
    assert.ok(Number.isFinite(solar.day) && solar.close <= 1);
  }
});

test("for readers who asked for less motion nothing runs by itself, and changes are done at once", () => {
  const solar = new Solar(new Date(), true);
  const at = solar.day;
  run(solar, 2);
  assert.equal(solar.day, at);
  solar.wish("near:mars");
  solar.tick(1 / 60);
  assert.ok(solar.look === "near" && solar.close === 1 && !solar.moving);
});

test("how fast time runs is said in plain words", () => {
  assert.deepEqual([0, 1, 14, -60, 365, 0.14, 0.01].map(paceName), ["Time stands still", "1 day a second", "14 days a second", "2 months back a second", "1 year a second", "3 hours a second", "14 minutes a second"]);
});
