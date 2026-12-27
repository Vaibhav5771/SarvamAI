import hall from "../../data/interior.json" with { type: "json" };
// With its ending, as the tests load this file without a bundler.
import { deskOf } from "../AudiobookScene/screen.ts";
import { FRONT_DESK, MINE } from "../../data/cabinets.ts";

/** Smriti as the hall's guide: where she waits, and which place the reader is at. Plain data, no three.js drawing. */

/** The globe's glass, in metres. */
export const RADIUS = 0.135;
/** The top of her stand, and the middle of the globe over it, from the floor. */
export const STAND_TOP = 1;
export const HOVER = STAND_TOP + 0.085 + RADIUS;
export const WAITING = { x: hall.guide.x, y: hall.room.floor + HOVER, z: hall.guide.z };

/** Seconds: at the doors she is noticed first, and then comes. */
export const COMING = { wait: 0.7, fly: 2 };

const NEAR = 3; // metres: from further off she goes over the cabinets, not through them
const OVER = hall.room.floor + 3.1; // clear of the free-standing ones, and under the ceiling
/** How high her way between two places bends, for a curve that passes halfway between its ends and this. */
export const bendOver = (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => {
  const middle = (from.y + to.y) / 2;
  return Math.hypot(from.x - to.x, from.z - to.z) < NEAR ? middle + 0.42 : 2 * OVER - middle;
};

/** What she has something to say about: a genre's id, or one of these. Her words are in api/hall_guide.py. */
export type PlaceId = "entrance" | "door" | "book" | "desk" | (string & {});

type Where = { target: string | null; door: number | null; book: number | null; arrived: boolean; settled: boolean; /** how far the book on the front desk is, and whether the reader's own shelf is empty */ desk?: string; empty?: boolean };
/** Where the reader stands; null while they walk. */
export function placeOf({ target, door, book, arrived, settled, desk = FRONT_DESK, empty }: Where): PlaceId | null {
  if (!arrived) return null;
  if (target === null) return "entrance";
  if (deskOf(target) !== null) return "desk";
  if (target === FRONT_DESK) return desk;
  if (target === MINE.id && empty) return "mine-empty";
  if (book !== null) return "book";
  if (door !== null) return settled ? "door" : null;
  return target;
}

/** The same as the API knows it, where only the cabinet matters. */
export const spotOf = (target: string | null) => (target === null ? "entrance" : deskOf(target) !== null ? "audiobooks" : target);

/** The reader's eyes, written by the hall's canvas on each picture it draws, for the globe that floats over it. */
export const sight = { x: 0, z: 0, yaw: 0 };
