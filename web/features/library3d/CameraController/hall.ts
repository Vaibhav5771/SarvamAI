import { CurvePath, LineCurve, MathUtils, QuadraticBezierCurve, Vector2 } from "three";

import { CABINETS, type Genre } from "../data/cabinets.ts";
import hall from "../data/interior.json" with { type: "json" };

/** Where a reader may stand or walk in the lobby, as plain geometry.
    x is across the room and y holds the page's z, which runs from the doors (+) to the back wall (-). */

export type { Genre };

const { cabinet, stand, room, desk, tables, guide, solar } = hall;
/** Eye height over the ground outside; the lobby's floor lies three steps up. */
export const EYE_HEIGHT = 1.65 + room.floor;
/** Nearest the eye may come to anything solid. */
export const CLEARANCE = 0.5;

/** Upright in portrait, a little wider in height so shelves and ceiling both show. */
export const lens = (aspect: number) => (aspect > 1 ? 58 : 70);

/** Something solid: its middle, half its size, and its turn. */
type Block = { at: Vector2; half: Vector2; turn: number };
const block = (x: number[], z: number[]): Block => ({ at: new Vector2((x[0] + x[1]) / 2, (z[0] + z[1]) / 2), half: new Vector2((x[1] - x[0]) / 2, (z[1] - z[0]) / 2), turn: 0 });
const BLOCKS: Block[] = [
  block(desk.x, [room.z[0], desk.z[1]]), // readers don't go behind the desk
  ...tables.map((t) => block(t.x, t.z)),
  block([guide.x - guide.radius, guide.x + guide.radius], [guide.z - guide.radius, guide.z + guide.radius]), // Smriti's stand
  block([solar.x - solar.radius, solar.x + solar.radius], [solar.z - solar.radius, solar.z + solar.radius]),
  ...CABINETS.map((g) => ({ at: new Vector2(...(g.at as [number, number])), half: new Vector2(g.width / 2, cabinet.depth / 2), turn: MathUtils.degToRad(g.facing) })),
];
const ORIGIN = new Vector2();
const inside = (p: Vector2, b: Block) => p.clone().sub(b.at).rotateAround(ORIGIN, b.turn);
const corners = (b: Block, out: number) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new Vector2(x * (b.half.x + out), y * (b.half.y + out)).rotateAround(ORIGIN, -b.turn).add(b.at));

const toBlock = (p: Vector2, b: Block) => {
  const q = inside(p, b);
  return Math.hypot(Math.max(0, Math.abs(q.x) - b.half.x), Math.max(0, Math.abs(q.y) - b.half.y));
};
const toWalls = (p: Vector2) => Math.min(p.x - room.x[0], room.x[1] - p.x, p.y - room.z[0], room.z[1] - p.y);

/** Distance from a point to the nearest cabinet, table, wall or the desk. */
export const clearanceAt = (p: Vector2) => Math.min(toWalls(p), ...BLOCKS.map((b) => toBlock(p, b)));

/** Does the straight line from a to b go through the block? */
function crosses(a: Vector2, b: Vector2, solid: Block) {
  const [p, q] = [inside(a, solid), inside(b, solid)];
  let [enter, leave] = [0, 1];
  for (const k of ["x", "y"] as const) {
    const d = q[k] - p[k];
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p[k]) >= solid.half[k]) return false;
      continue;
    }
    const [t0, t1] = [(-solid.half[k] - p[k]) / d, (solid.half[k] - p[k]) / d];
    enter = Math.max(enter, Math.min(t0, t1));
    leave = Math.min(leave, Math.max(t0, t1));
  }
  return enter < leave;
}

function toLine(p: Vector2, a: Vector2, b: Vector2) {
  const d = b.clone().sub(a);
  const t = MathUtils.clamp(p.clone().sub(a).dot(d) / (d.lengthSq() || 1), 0, 1);
  return p.distanceTo(d.multiplyScalar(t).add(a));
}

/** Can the reader go straight from a to b? The room is a rectangle, so walls only matter at the ends. */
const open = (a: Vector2, b: Vector2) =>
  BLOCKS.every((s) => !crosses(a, b, s) && Math.min(toBlock(a, s), toBlock(b, s), ...corners(s, 0).map((c) => toLine(c, a, b))) >= CLEARANCE - 1e-6);

/** Square in front of a point `x` across a cabinet, `wanted` metres from its face or as far as the room allows. */
function facingSpot({ at, facing }: Genre, x: number, wanted: number) {
  const a = MathUtils.degToRad(facing);
  const spot = (away: number) => {
    const z = cabinet.depth / 2 + away;
    return new Vector2(at[0] + x * Math.cos(a) + z * Math.sin(a), at[1] - x * Math.sin(a) + z * Math.cos(a));
  };
  let away = CLEARANCE + 0.03;
  while (away + 0.02 <= wanted && clearanceAt(spot(away + 0.02)) >= CLEARANCE + 0.03) away += 0.02;
  return spot(away);
}
/** From how far a width is seen whole. */
const seenFrom = (width: number, aspect: number) => width / 2 / (Math.tan(MathUtils.degToRad(lens(aspect) / 2)) * aspect);

/** Where the whole cabinet is in view. */
export const viewingSpot = (genre: Genre, aspect: number) =>
  facingSpot(genre, 0, Math.max(cabinet.viewing, genre.height * 0.9, seenFrom(genre.width + 0.4, aspect)));

/** Width of one door's opening, and where its middle is across the cabinet. */
export const openingOf = ({ width, bays }: { width: number; bays: number }, door: number) => {
  const bay = (width - 2 * cabinet.post) / bays;
  return { width: bay, x: -width / 2 + cabinet.post + (door + 0.5) * bay };
};

/** Before one open door, near enough to read the spines behind it. */
export function doorSpot(genre: Genre, door: number, aspect: number) {
  const { x, width } = openingOf(genre, door);
  return facingSpot(genre, x, Math.max(cabinet.reading, seenFrom(width + 0.1, aspect)));
}

const EYE_IN = EYE_HEIGHT - room.floor;
/** How far to tip the head at a cabinet: to its middle, and further up if its sign would be lost. */
export function tiltAt(genre: Genre, spot: Vector2, aspect: number) {
  const away = Math.hypot(genre.at[0] - spot.x, genre.at[1] - spot.y) - cabinet.depth / 2;
  const [top, foot] = [Math.atan((genre.height - EYE_IN) / away), Math.atan(EYE_IN / away)];
  return Math.max((top - foot) / 2, top - MathUtils.degToRad(lens(aspect) / 2 - 6)); // 6 degrees for the page's header
}
/** And before an open door: a little down, to the shelves around chest height, where most titles are. */
export const READING_TILT = -0.14;

/** Before the solar system, on the hall's side of its table, with the wall behind it. */
export const solarSpot = () => ({ spot: new Vector2(solar.x - 1.75, solar.z), heading: -Math.PI / 2, tilt: -0.3 });

export const entranceSpot = () => new Vector2(stand.x, stand.z);

const TURN_OUT = 0.65; // the places to turn stand this far off every corner
const ROUND = 0.9; // metres before a turn where the feet begin to curve, where there is room to
const TURNS = BLOCKS.flatMap((b) => corners(b, TURN_OUT)).filter((p) => clearanceAt(p) >= CLEARANCE);

/** The shortest way round the furniture, as the places to pass. */
function route(from: Vector2, to: Vector2) {
  const places = [from, ...TURNS, to];
  const goal = places.length - 1;
  const far = places.map(() => Infinity);
  const via = places.map(() => 0);
  const left = new Set(places.keys());
  far[0] = 0;
  while (left.size) {
    const i = [...left].reduce((a, b) => (far[b] < far[a] ? b : a));
    if (i === goal || far[i] === Infinity) break;
    left.delete(i);
    for (const j of left) {
      const d = far[i] + places[i].distanceTo(places[j]);
      if (d < far[j] && open(places[i], places[j])) [far[j], via[j]] = [d, i];
    }
  }
  if (far[goal] === Infinity) return null;
  const path = [to];
  for (let i = goal; i !== 0; i = via[i]) path.unshift(places[via[i]]);
  return path;
}

/** The walk from one place to another, round every shelf, with its turns rounded off. */
export function walkBetween(from: Vector2, to: Vector2) {
  const stops = route(from, to);
  if (!stops) throw new Error("no way through the hall; run hall.test.mjs after changing interior.json");
  const walk = new CurvePath<Vector2>();
  let at = stops[0];
  for (let i = 1; i < stops.length - 1; i++) {
    const [before, turn, after] = [stops[i - 1], stops[i], stops[i + 1]];
    const bend = (reach: number) =>
      new QuadraticBezierCurve(turn.clone().add(before.clone().sub(turn).setLength(reach)), turn, turn.clone().add(after.clone().sub(turn).setLength(reach)));
    let reach = Math.min(ROUND, before.distanceTo(turn) / 2, turn.distanceTo(after) / 2);
    let curve = bend(reach);
    while (reach > 0.02 && curve.getPoints(16).some((p) => clearanceAt(p) < CLEARANCE)) curve = bend((reach *= 0.8));
    walk.add(new LineCurve(at, curve.v0));
    walk.add(curve);
    at = curve.v2;
  }
  walk.add(new LineCurve(at, to));
  return walk;
}

/** Heading that looks from one place to another; 0 faces the back wall, positive turns left. */
export const headingTo = (from: Vector2, x: number, z: number) => Math.atan2(from.x - x, from.y - z);

/** The same heading, written so that turning to it from `from` goes the short way round. */
export const shortWay = (from: number, to: number) => from + MathUtils.euclideanModulo(to - from + Math.PI, 2 * Math.PI) - Math.PI;
