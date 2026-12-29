/** Where the Sun, the Moon and the planets are, as plain numbers. SolarStage.ts makes a picture of them. */

export const BODIES = ["sun", "mercury", "venus", "earth", "moon", "mars", "jupiter", "saturn", "uranus", "neptune"] as const;
export type Body = (typeof BODIES)[number];

/** The model's own lengths. Sizes and distances are drawn to be seen, not to scale. */
export const SIZE: Record<Body, number> = { sun: 0.0105, mercury: 0.0027, venus: 0.0045, earth: 0.0054, moon: 0.0013, mars: 0.0042, jupiter: 0.0115, saturn: 0.0088, uranus: 0.0068, neptune: 0.0066 };
/** Saturn's rings reach from here to here, times its own size. */
export const RINGS = { from: 1.24, to: 2.27 };
/** The farthest anything comes from the middle. */
export const REACH = 0.179;

/** Real ones, for noon on 1 January 2000: days for one round, mean longitude, longitude of the point nearest the Sun, and how far
    from round the way is. The direction from the Sun comes out right to about a degree for centuries around now. */
const ROUND: Record<Exclude<Body, "sun">, { days: number; from: number; near: number; oval: number }> = {
  mercury: { days: 87.9691, from: 252.25, near: 77.46, oval: 0.20563 },
  venus: { days: 224.7008, from: 181.98, near: 131.56, oval: 0.00677 },
  earth: { days: 365.2564, from: 100.46, near: 102.94, oval: 0.01671 },
  moon: { days: 27.32166, from: 218.32, near: 83.35, oval: 0.0549 },
  mars: { days: 686.9796, from: 355.45, near: 336.06, oval: 0.0934 },
  jupiter: { days: 4332.589, from: 34.4, near: 14.73, oval: 0.04839 },
  saturn: { days: 10759.22, from: 49.94, near: 92.6, oval: 0.05386 },
  uranus: { days: 30685.4, from: 313.24, near: 170.95, oval: 0.04726 },
  neptune: { days: 60189, from: 304.88, near: 44.96, oval: 0.00859 },
};
export const daysOf = (body: Body) => ROUND[body === "sun" ? "earth" : body].days;
const PERIGEE = 0.11140353; // degrees a day: the Moon's nearest point walks round the Earth in nine years

/** How far from the Sun each goes round, and the Moon from the Earth. */
export const ORBIT = { mercury: 0.019, venus: 0.0305, earth: 0.047, moon: 0.0082, mars: 0.064, jupiter: 0.086, saturn: 0.118, uranus: 0.15, neptune: 0.172 };
/** Those with a way of their own round the Sun. */
export const PLANETS = ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "uranus", "neptune"] as const;

/** Jupiter's four, as Galileo found them: days for one round, and how far they are drawn, times Jupiter's own size. */
export const MOONS = [
  { days: 1.769, far: 1.55, size: 0.075, tone: [0.85, 0.72, 0.35] },
  { days: 3.551, far: 1.95, size: 0.066, tone: [0.8, 0.74, 0.66] },
  { days: 7.155, far: 2.5, size: 0.11, tone: [0.5, 0.45, 0.4] },
  { days: 16.689, far: 3.15, size: 0.1, tone: [0.3, 0.27, 0.25] },
] as const;

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (v: number) => v * v * (3 - 2 * v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const toward = (v: number, goal: number, by: number) => (v < goal ? Math.min(goal, v + by) : Math.max(goal, v - by));

const RAD = Math.PI / 180;
/** The direction of a planet from the Sun, or of the Moon from the Earth, in radians. Days count from noon on 1 January 2000. */
export function longitude(body: Exclude<Body, "sun">, day: number) {
  const { days, from, near, oval: e } = ROUND[body];
  const mean = (from + (360 * day) / days) * RAD;
  const since = mean - (near + (body === "moon" ? PERIGEE * day : 0)) * RAD;
  return mean + (2 * e - e ** 3 / 4) * Math.sin(since) + 1.25 * e * e * Math.sin(2 * since) + (13 / 12) * e ** 3 * Math.sin(3 * since);
}

export type Spot = { x: number; y: number; z: number };
export const on = (r: number, a: number): Spot => ({ x: r * Math.cos(a), y: 0, z: -r * Math.sin(a) }); // the way they go, seen from the north

export function placeOf(body: Body, day: number): Spot {
  if (body === "sun") return { x: 0, y: 0, z: 0 };
  const own = on(ORBIT[body], longitude(body, day));
  if (body !== "moon") return own;
  const earth = placeOf("earth", day);
  return { x: earth.x + own.x, y: 0, z: earth.z + own.z };
}

/** The day nearest `day` on which `body` is closest to a point: how a reader leads a planet along, and all the others with it. */
export function dayAt(body: Body, day: number, x: number, z: number) {
  const far = (d: number) => {
    const p = placeOf(body, d);
    return (p.x - x) ** 2 + (p.z - z) ** 2;
  };
  let best = day;
  let step = daysOf(body) / 24;
  for (let i = 0; i < 40; i++) {
    const [back, on_] = [far(best - step), far(best + step)];
    const here = far(best);
    if (back < here && back <= on_) best -= step;
    else if (on_ < here) best += step;
    else step /= 2;
    if (Math.abs(best - day) > daysOf(body) / 4) break; // the rest of the way with the next movement of the hand
  }
  return best;
}

/** The day nearest `day` when Venus stands between the Earth and the Sun. */
export function venusBetween(day: number) {
  const apart = (d: number) => Math.sin(longitude("venus", d) - longitude("earth", d));
  let best = day;
  for (let d = day - 40; d < day + 40; d++) {
    if (Math.cos(longitude("venus", d) - longitude("earth", d)) < 0 || apart(d) > 0 || apart(d + 1) <= 0) continue;
    let [a, b] = [d, d + 1];
    for (let i = 0; i < 24; i++) [a, b] = apart((a + b) / 2) > 0 ? [a, (a + b) / 2] : [(a + b) / 2, b];
    best = a;
  }
  return best;
}

/** A star near enough to shift, and the far ones behind it: which way they stand, how far the far ones are, and the nearest the
    near one comes. Seen from the Earth in January and in July they are looked at from either side. */
export const STAR = { way: longitude("earth", 1099) - Math.PI / 2, wall: 0.2, from: 0.085 }; // 1099: 4 January 2003
/** `far` from 0 to 1 is how far the near star is pushed away; at 1 it is as far as all the others. */
export const starAt = (far: number) => lerp(STAR.from, STAR.wall, far);
/** Where among the far stars the near one is seen, to the right of its true place: it is never where the Earth is. */
export function shiftOf(day: number, far: number) {
  const aside = ORBIT.earth * Math.sin(longitude("earth", day) - STAR.way); // to the left, looking out to the star
  const along = ORBIT.earth * Math.cos(longitude("earth", day) - STAR.way);
  const d = starAt(far);
  return (aside * (STAR.wall - d)) / (d - along);
}
/** The far stars: across and up from the middle of the view, and how bright. */
export const FAR_STARS = [
  [-0.071, 0.012, 0.9], [-0.058, -0.031, 0.5], [-0.052, 0.036, 0.6], [-0.041, 0.006, 0.4], [-0.034, -0.045, 0.8], [-0.029, 0.027, 0.5], [-0.018, 0.049, 0.7], [-0.014, -0.02, 1],
  [-0.004, 0.022, 0.4], [0.003, -0.05, 0.5], [0.009, 0.041, 0.9], [0.016, -0.031, 0.4], [0.024, 0.015, 0.7], [0.031, -0.013, 0.5], [0.036, 0.046, 0.5], [0.044, -0.042, 0.9],
  [0.049, 0.022, 0.4], [0.057, -0.009, 0.8], [0.066, 0.033, 0.6], [0.073, -0.028, 0.5],
] as const;

const NOON = Date.UTC(2000, 0, 1, 12);
export const dayOf = (date: Date) => (date.getTime() - NOON) / 864e5;
export const dateOf = (day: number) => new Date(NOON + day * 864e5);
