import { Quaternion, Vector3 } from "three";

/** Where the reader's eyes are at the solar system: written by SolarStage.ts, read by InteriorCamera.tsx, which blends it into
    their own by `k`. `aside` is how much of the picture is covered on its right and at its foot, in pixels. */
export const solarEye = { k: 0, position: new Vector3(), quaternion: new Quaternion(), fov: 40, near: 0.1, aside: { x: 0, y: 0 } };
