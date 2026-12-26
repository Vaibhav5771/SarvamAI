import { gsap } from "gsap";
import { MathUtils, type PerspectiveCamera } from "three";

import { EYE, frameExterior } from "./framing";
import { lens as lensInside } from "./hall";

const CADENCE = 1.85; // footsteps a second

type Walk = { duration: number; ease?: string; /** how much the steps are felt, 0..1 */ gait?: number };

/** Height of the ground on the way in: path, three steps, then the terrace and hall. */
const groundAt = (z: number) => 0.45 * MathUtils.smoothstep(-z, -6.3, -4.7);

/** A walking person's eye. Tween it with `walkTo`, `look` and `openLens`;
    `apply` turns the result into a camera once a frame. */
export class CameraController {
  /** While false the camera belongs to someone else (ExteriorCamera). */
  active = false;

  // Plain numbers, so GSAP can tween them. `lens` goes from the login page's framing (0) to a walker's view (1).
  private pose = { x: 0, lift: 0, z: EYE.z as number, yaw: 0, pitch: 0, lens: 0, gait: 0, steps: 0 };

  constructor(private camera: PerspectiveCamera) {}

  get z() {
    return this.pose.z;
  }

  /** Take over from wherever the camera stands now, so nothing jumps. */
  take() {
    const { x, y, z } = this.camera.position;
    Object.assign(this.pose, { x, z, lift: y - EYE.y - groundAt(z), yaw: 0, pitch: 0, lens: 0, gait: 0, steps: 0 });
    this.active = true;
  }

  /** Hand the camera back as the login page had it. */
  release() {
    gsap.killTweensOf(this.pose);
    this.active = false;
    this.camera.position.set(EYE.x, EYE.y, EYE.z);
    this.camera.rotation.set(0, 0, 0);
  }

  walkTo(z: number, { duration, ease = "power1.inOut", gait = 1 }: Walk) {
    const settle = Math.min(0.9, duration / 3);
    return gsap
      .timeline()
      .to(this.pose, { z, duration, ease }, 0)
      .to(this.pose, { x: 0, lift: 0, duration: duration * 0.6, ease: "sine.inOut" }, 0)
      .to(this.pose, { steps: `+=${duration * CADENCE}`, duration, ease: "none" }, 0)
      .to(this.pose, { gait, duration: settle, ease: "sine.inOut" }, 0)
      .to(this.pose, { gait: 0, duration: settle, ease: "sine.inOut" }, duration - settle);
  }

  /** Turn the head. Radians; positive is left and up. */
  look(to: { yaw?: number; pitch?: number }, duration: number) {
    return gsap.to(this.pose, { ...to, duration, ease: "sine.inOut" });
  }

  openLens(lens: 0 | 1, duration: number) {
    return gsap.to(this.pose, { lens, duration, ease: "sine.inOut" });
  }

  apply(width: number, height: number) {
    if (!this.active) return;
    const { x, lift, z, yaw, pitch, lens, gait, steps } = this.pose;
    const { camera } = this;
    const foot = steps * Math.PI; // one half-turn per step: up and down each step, side to side every two
    camera.position.set(
      x + Math.sin(foot) * 0.022 * gait,
      EYE.y + groundAt(z) + lift - Math.cos(foot * 2) * 0.026 * gait,
      z,
    );
    camera.rotation.set(pitch + Math.sin(foot * 2) * 0.0022 * gait, yaw, -Math.sin(foot) * 0.003 * gait, "YXZ");

    const from = frameExterior(width, height);
    camera.fov = MathUtils.lerp(from.fov, lensInside(width / height), lens);
    camera.near = 0.1;
    camera.setViewOffset(width, height, from.offsetX * (1 - lens), from.offsetY * (1 - lens), width, height);
  }
}
