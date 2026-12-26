import { Euler, MathUtils, Quaternion, Vector2, Vector3 } from "three";

import hall from "../../data/interior.json" with { type: "json" };
// With its ending, as the tests load this file without a bundler.
import { EYE_HEIGHT, headingTo, lens, shortWay } from "../../CameraController/hall.ts";
import { isUpright, screenIn, tabletSize } from "./screen.ts";

/** The listening desk: the far seat of the first reading table. Places are the page's own metres; the table and its
    chairs are the bake's (tools/library-model/interior.py), and only what stands on it is made here. */

const { room, tables } = hall;
const middle = (tables[0].z[0] + tables[0].z[1]) / 2;
export const TOP = room.floor + 0.75;

const AWAY = MathUtils.degToRad(62); // from the wall, back into the hall: the reader sees its whole length past the tablet
const TILT = 0.12; // it leans back, and the reader looks down on it squarely
/** The middle of the screen, and the way it looks. */
export const tabletPose = {
  position: new Vector3(tables[0].x[1] - 0.7, TOP + 0.24, middle - 0.79),
  quaternion: new Quaternion().setFromEuler(new Euler(-TILT, AWAY - Math.PI / 2, 0, "YXZ")),
};
export const headphonesPose = { position: new Vector3(tables[0].x[1] - 0.36, TOP, middle - 0.62), turn: -1.05 };

/** Where the headphones hang: the middle between their cups. */
export const HUNG = headphonesPose.position.clone().add(new Vector3(0, 0.072, 0));

/** A person at a screen sees less around it than one looking down a hall. */
export const seatLens = (aspect: number) => (isUpright(aspect) ? lens(aspect) : 50);

export type Eye = { x: number; y: number; z: number; yaw: number; pitch: number; fov: number };

/** Behind the chairs, where the whole desk is in view. */
export const deskSpot = () => new Vector2(tables[0].x[0] - 0.62, middle);
const toDesk = () => headingTo(deskSpot(), (tabletPose.position.x + headphonesPose.position.x) / 2, (tabletPose.position.z + headphonesPose.position.z) / 2);
export const DESK_HEADING = toDesk();
export const DESK_TILT = -0.42;

/** The reader's eyes once seated, straight before the screen. */
export function seatedEye(width: number, height: number): Eye {
  const aspect = width / height;
  const fov = seatLens(aspect);
  const away = tabletSize(aspect).height / (screenIn(width, height).height / height) / 2 / Math.tan(MathUtils.degToRad(fov / 2));
  const at = new Vector3(0, 0, away).applyQuaternion(tabletPose.quaternion).add(tabletPose.position);
  return { ...at, yaw: AWAY - Math.PI / 2, pitch: -TILT, fov };
}

/** Between the two chairs, then round into the far one: from standing (0) to seated (1). */
export function sittingDown(from: Eye, to: Eye, s: number): Eye {
  const between = { x: tables[0].x[0] + 0.68, z: middle + 0.06 };
  const bend = (a: number, b: number, c: number) => (1 - s) * (1 - s) * a + 2 * s * (1 - s) * b + s * s * c;
  const down = MathUtils.smootherstep(s, 0.3, 1);
  const turn = MathUtils.smootherstep(s, 0.25, 1);
  return {
    x: bend(from.x, between.x, to.x),
    z: bend(from.z, between.z, to.z),
    y: MathUtils.lerp(from.y, to.y, down),
    yaw: MathUtils.lerp(from.yaw, shortWay(from.yaw, to.yaw), turn),
    pitch: MathUtils.lerp(from.pitch, to.pitch, turn),
    fov: MathUtils.lerp(from.fov, to.fov, MathUtils.smootherstep(s, 0.45, 1)),
  };
}

export const standingEye = (aspect: number): Eye => ({ x: deskSpot().x, z: deskSpot().y, y: EYE_HEIGHT, yaw: DESK_HEADING, pitch: DESK_TILT, fov: lens(aspect) });

/** Seconds. The headphones are taken up as the reader settles, and hung back before they rise. */
export const TIMES = { sit: 2.8, take: 1.9, wear: 2.1, off: 1.9, rise: 1.5, stand: 2.4 };

/** The headphones from their stand (0), up before the reader's face, and over their head (1). Their origin is the
    middle between the cups; `stretch` is how far the hands pull the cups apart. */
export function wearing(w: number, eye: Eye) {
  const look = new Quaternion().setFromEuler(new Euler(eye.pitch, eye.yaw, 0, "YXZ"));
  const seen = (right: number, up: number, ahead: number) => new Vector3(right, up, -ahead).applyQuaternion(look).add(new Vector3(eye.x, eye.y, eye.z));
  const stops = [HUNG, HUNG.clone().add(new Vector3(-0.02, 0.2, 0)), seen(0.03, 0.03, 0.34), seen(0, 0.09, 0.16), seen(0, -0.02, -0.09)];
  const at = [0, 0.24, 0.6, 0.8, 1];
  const i = Math.max(0, at.findIndex((t, k) => k > 0 && w <= t) - 1);
  const t = (w - at[i]) / (at[i + 1] - at[i]);
  // a curve through the stops, so nothing stops on the way
  const p = (k: number) => stops[MathUtils.clamp(k, 0, stops.length - 1)];
  const spline = (axis: "x" | "y" | "z") => {
    const [a, b, c, d] = [p(i - 1)[axis], p(i)[axis], p(i + 1)[axis], p(i + 2)[axis]];
    const [m0, m1] = [(c - a) / 2, (d - b) / 2];
    return (2 * t ** 3 - 3 * t * t + 1) * b + (t ** 3 - 2 * t * t + t) * m0 + (-2 * t ** 3 + 3 * t * t) * c + (t ** 3 - t * t) * m1;
  };
  const rest = new Quaternion().setFromEuler(new Euler(0, headphonesPose.turn, 0));
  return {
    position: new Vector3(spline("x"), spline("y"), spline("z")),
    quaternion: rest.slerp(look, MathUtils.smootherstep(w, 0.15, 0.6)),
    stretch: 1 + 0.75 * MathUtils.smoothstep(w, 0.45, 0.78),
  };
}
