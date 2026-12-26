import binding from "../../data/binding.json" with { type: "json" };

/** The shape of an open book's pages and cover as plain numbers, seen from above its head.
    `across` is metres from the gutter, positive to the left; `up` is metres toward the reader from the gutter. */

/** Where the leaves are bound, metres behind the spine, and the thickness of a cover board. */
export const { gutter: GUTTER, board: BOARD } = binding;
export const SEGMENTS = 28;
export const ROWS = 6;

const SWELL = 0.0062; // how high open pages arch beside the gutter
const FLYLEAF = 0.0009; // the left page lies this much over the inside of the cover
const LEAF = 0.0003; // and this much more for every leaf turned
const MOST = 0.0035;
const CURL = 0.5; // how far the free edge runs ahead of the bound one, then behind it

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (v: number, lo = 0, hi = 1) => {
  const t = clamp((v - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};

export type Side = "left" | "right";
/** How the book lies: how far the pages have swelled (0 shut, 1 open), and how many leaves lie on the left. */
export type Lie = { swell: number; turned: number };
export type Point = { across: number; up: number; /** the paper's heading: 0 to the right, π to the left */ angle: number };

/** Distances from the gutter along a leaf, closer together where it bends most. */
export const along = (width: number) => Array.from({ length: SEGMENTS + 1 }, (_, i) => width * (i / SEGMENTS) ** 1.5);

/** How steeply a lying page rises at `s` from the gutter. */
function slope(side: Side, s: number, width: number, { swell, turned }: Lie) {
  const u = s / width;
  const arch = ((6.75 * SWELL * swell) / width) * (1 - u) * (1 - 3 * u);
  const lift = side === "left" ? FLYLEAF + Math.min(MOST, turned * LEAF) : 0;
  return Math.atan(arch + (lift / 0.004) * Math.exp(-s / 0.004));
}

/** Follow the paper out from the gutter; it never stretches. */
function follow(width: number, angleAt: (s: number) => number): Point[] {
  const at = along(width);
  let [across, up] = [0, 0];
  return at.map((s, i) => {
    if (i) {
      const step = s - at[i - 1];
      const a = angleAt((s + at[i - 1]) / 2);
      across -= Math.cos(a) * step;
      up += Math.sin(a) * step;
    }
    return { across, up, angle: angleAt(s) };
  });
}

/** A page at rest. */
export const lying = (side: Side, width: number, lie: Lie) =>
  follow(width, (s) => (side === "right" ? slope("right", s, width, lie) : Math.PI - slope("left", s, width, lie)));

/** A leaf part of the way from right (0) to left (1). It lifts by its free edge, and lands on it last.
    `row` is 0 at the foot and 1 at the head: the foot, where a finger would be, goes a little ahead. */
export function turning(t: number, row: number, width: number, lie: Lie) {
  const own = clamp(t + 0.045 * Math.sin(Math.PI * t) * (1 - 2 * row));
  const behind = smooth(own, 0.2, 0.75);
  return follow(width, (s) => {
    const u = s / width;
    const belly = 0.24 * Math.sin(Math.PI * u) * Math.sin(Math.PI * own); // the air holds its middle back
    const lag = (1 - u) * (1 - behind) + u * behind + belly;
    const p = smooth(own * (1 + CURL) - CURL * lag);
    const [from, to] = [slope("right", s, width, lie), Math.PI - slope("left", s, width, { ...lie, turned: lie.turned + 1 })];
    return from + (to - from) * p;
  });
}

/** How far a leaf is turned when its edge has gone `part` of the way from the right edge of the book to the left one. */
export function turnFor(part: number) {
  const goal = 2 * clamp(part) - 1;
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 18; i++) {
    const t = (lo + hi) / 2;
    if (turning(t, 0.5, 1, { swell: 0, turned: 0 })[SEGMENTS].across < goal) lo = t;
    else hi = t;
  }
  return (lo + hi) / 2;
}

/** Pages swell as the cover leaves them. `cover` is its turn, 0 shut to 1 flat open. */
export const swellAt = (cover: number) => smooth(cover, 0.12, 0.8);

/** Taking the cover and the first leaf through opening, 0..1. */
export const opening = (c: number) => ({ cover: smooth(c, 0, 0.62), leaf: smooth(c, 0.4, 1) });
/** And through closing: everything on the left goes back as one, with the cover behind it. */
export const closing = (c: number) => ({ leaf: 1 - smooth(c, 0, 0.62), cover: 1 - smooth(c, 0.3, 1) });

/** The height of a curve over a place, or null where it doesn't reach. */
export function heightOver(curve: Point[], across: number) {
  let best: number | null = null;
  for (let i = 1; i < curve.length; i++) {
    const [a, b] = [curve[i - 1], curve[i]];
    const [lo, hi] = [Math.min(a.across, b.across), Math.max(a.across, b.across)];
    if (across < lo || across > hi) continue;
    const h = hi - lo < 1e-9 ? Math.min(a.up, b.up) : a.up + ((across - a.across) / (b.across - a.across)) * (b.up - a.up);
    best = best === null ? h : Math.min(best, h);
  }
  return best;
}
