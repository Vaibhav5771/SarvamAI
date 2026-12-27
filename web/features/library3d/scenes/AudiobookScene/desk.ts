import { Euler, MathUtils, Quaternion, Vector2, Vector3 } from "three";

import hall from "../../data/interior.json" with { type: "json" };
// With its ending, as the tests load this file without a bundler.
import { EYE_HEIGHT, headingTo, lens, shortWay } from "../../CameraController/hall.ts";
import { isUpright, screenIn, tabletSize } from "./screen.ts";

/** The listening desks: one at each seat of the two reading tables. Places are the page's own metres; tables and
    chairs are the bake's (tools/library-model/interior.py), and only what stands on the tables is made here. */

const { room, tables } = hall;
export const TOP = room.floor + 0.75;

const AWAY = MathUtils.degToRad(62); // from the wall, along the hall: the reader sees its length past the tablet
const TILT = 0.12; // it leans back, and the reader looks down on it squarely

export type Place = {
  table: (typeof tables)[number];
  /** the middle of the table's length */
  middle: number;
  /** the far half of the table (-1), with a view to the back of the hall, or the near one (1), with a view to the doors */
  side: 1 | -1;
  /** the middle of the screen, and the way it looks */
  tablet: { position: Vector3; quaternion: Quaternion; yaw: number };
  /** the foot of their stand */
  headphones: { position: Vector3; turn: number };
  /** where the headphones hang: the middle between their cups */
  hung: Vector3;
  /** where the reader stands before sitting down, with the desk in view */
  spot: Vector2;
  heading: number;
  tilt: number;
  /** what the way into the chair bends round, x and z */
  bend: { x: number; z: number };
};

/** `stand` and `bend` are metres from the middle of the table's length, toward the doors. */
function place(at: number, side: 1 | -1, stand: number, bend: { x: number; z: number }): Place {
  const table = tables[at];
  const middle = (table.z[0] + table.z[1]) / 2;
  const mirrored = (yaw: number) => (side < 0 ? yaw : Math.PI - yaw);
  const yaw = mirrored(AWAY - Math.PI / 2);
  const tablet = { position: new Vector3(table.x[1] - 0.7, TOP + 0.24, middle + side * 0.79), quaternion: new Quaternion().setFromEuler(new Euler(-TILT, yaw, 0, "YXZ")), yaw };
  const headphones = { position: new Vector3(table.x[1] - 0.36, TOP, middle + side * 0.62), turn: mirrored(-1.05) };
  const spot = new Vector2(table.x[0] - 0.62, middle + stand);
  const [x, z] = [(tablet.position.x + headphones.position.x) / 2, (tablet.position.z + headphones.position.z) / 2];
  return {
    table, middle, side, tablet, headphones, spot,
    hung: headphones.position.clone().add(new Vector3(0, 0.072, 0)),
    heading: headingTo(spot, x, z),
    tilt: -Math.atan(0.86 / Math.hypot(x - spot.x, z - spot.y)),
    bend: { x: bend.x, z: middle + bend.z },
  };
}

/** In the order of DESKS. At the first table the reader slips in between the chairs. The History cabinet stands close
    behind the second, so there they come from its near end: between the chairs to the far one, round the near one's outside. */
export const PLACES: Place[] = [
  place(0, -1, 0, { x: 7.88, z: 0.06 }),
  place(0, 1, 0, { x: 7.88, z: -0.06 }),
  place(1, -1, 0.52, { x: 7.8, z: -0.12 }),
  place(1, 1, 0.52, { x: 8.02, z: 1.5 }),
];

/** A person at a screen sees less around it than one looking down a hall. */
export const seatLens = (aspect: number) => (isUpright(aspect) ? lens(aspect) : 50);

export type Eye = { x: number; y: number; z: number; yaw: number; pitch: number; fov: number };

/** The reader's eyes once seated, straight before the screen. */
export function seatedEye({ tablet }: Place, width: number, height: number): Eye {
  const aspect = width / height;
  const fov = seatLens(aspect);
  const away = tabletSize(aspect).height / (screenIn(width, height).height / height) / 2 / Math.tan(MathUtils.degToRad(fov / 2));
  const at = new Vector3(0, 0, away).applyQuaternion(tablet.quaternion).add(tablet.position);
  return { x: at.x, y: at.y, z: at.z, yaw: tablet.yaw, pitch: -TILT, fov };
}

/** Round the chair and into it: from standing (0) to seated (1). */
export function sittingDown(place: Place, from: Eye, to: Eye, s: number): Eye {
  const bend = (a: number, b: number, c: number) => (1 - s) * (1 - s) * a + 2 * s * (1 - s) * b + s * s * c;
  const down = MathUtils.smootherstep(s, 0.3, 1);
  const turn = MathUtils.smootherstep(s, 0.25, 1);
  return {
    x: bend(from.x, place.bend.x, to.x),
    z: bend(from.z, place.bend.z, to.z),
    y: MathUtils.lerp(from.y, to.y, down),
    yaw: MathUtils.lerp(from.yaw, shortWay(from.yaw, to.yaw), turn),
    pitch: MathUtils.lerp(from.pitch, to.pitch, turn),
    fov: MathUtils.lerp(from.fov, to.fov, MathUtils.smootherstep(s, 0.45, 1)),
  };
}

export const standingEye = ({ spot, heading, tilt }: Place, aspect: number): Eye => ({ x: spot.x, z: spot.y, y: EYE_HEIGHT, yaw: heading, pitch: tilt, fov: lens(aspect) });

/** Seconds. The headphones are taken up as the reader settles, and hung back before they rise. */
export const TIMES = { sit: 2.8, take: 1.9, wear: 2.1, off: 1.9, rise: 1.5, stand: 2.4 };

/** The headphones from their stand (0), up before the reader's face, and over their head (1). Their origin is the
    middle between the cups; `stretch` is how far the hands pull the cups apart. */
export function wearing({ hung, headphones, side }: Place, w: number, eye: Eye) {
  const look = new Quaternion().setFromEuler(new Euler(eye.pitch, eye.yaw, 0, "YXZ"));
  const seen = (right: number, up: number, ahead: number) => new Vector3(right, up, -ahead).applyQuaternion(look).add(new Vector3(eye.x, eye.y, eye.z));
  const stops = [hung, hung.clone().add(new Vector3(-0.02, 0.2, 0)), seen(-side * 0.36, 0.03, 0.27), seen(-side * 0.05, 0.03, 0.17), seen(0, 0.07, 0.1), seen(0, -0.02, -0.09)]; // round the edge of the tablet, not through it
  const at = [0, 0.2, 0.42, 0.7, 0.85, 1];
  const i = Math.max(0, at.findIndex((t, k) => k > 0 && w <= t) - 1);
  const t = (w - at[i]) / (at[i + 1] - at[i]);
  // a curve through the stops, so nothing stops on the way
  const p = (k: number) => stops[MathUtils.clamp(k, 0, stops.length - 1)];
  const spline = (axis: "x" | "y" | "z") => {
    const [a, b, c, d] = [p(i - 1)[axis], p(i)[axis], p(i + 1)[axis], p(i + 2)[axis]];
    const [m0, m1] = [(c - a) / 2, (d - b) / 2];
    return (2 * t ** 3 - 3 * t * t + 1) * b + (t ** 3 - 2 * t * t + t) * m0 + (-2 * t ** 3 + 3 * t * t) * c + (t ** 3 - t * t) * m1;
  };
  const rest = new Quaternion().setFromEuler(new Euler(0, headphones.turn, 0));
  return {
    position: new Vector3(spline("x"), spline("y"), spline("z")),
    quaternion: rest.slerp(look, MathUtils.smootherstep(w, 0.15, 0.6)),
    stretch: 1 + 0.75 * MathUtils.smoothstep(w, 0.45, 0.78),
  };
}
