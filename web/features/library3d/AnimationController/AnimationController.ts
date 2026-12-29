import { gsap } from "gsap";
import type { Object3D } from "three";

import type { CameraController } from "../CameraController/CameraController";
import { EYE } from "../CameraController/framing";
import hall from "../data/interior.json" with { type: "json" };
import type { Outcome, Phase, Stage, StillSignedIn } from "./entrance";

const THRESHOLD_Z = 3.6; // where the reader waits for the doors, clear of the portal
const HALL_Z = hall.stand.z; // where InteriorCamera takes over: inside, with the open leaves already behind the picture's edges
const OPEN = 1.53; // radians: just short of square, so the leaves clear the frame
const WALK_AT = 0.35;
const APPROACH = 6;
const ANSWER_MS = 4000;

type Parts = {
  camera: CameraController;
  doors: { left: Object3D; right: Object3D };
  /** the login card on show; looked up when needed, as each page brings its own */
  panel: () => HTMLElement | null;
  /** the dark sheet that covers a skipped walk */
  veil: HTMLElement | null;
  /** ask the on-demand canvas for a frame */
  invalidate: () => void;
};

/** Plays the way in: card away, walk, doors, hall. One run at a time. The walk ends inside, in
    the same picture, and the hall's own camera carries on from there. */
export class AnimationController implements Stage {
  private timeline: gsap.core.Timeline | null = null;
  private panel: HTMLElement | null = null;
  private finish: ((o: Outcome) => void) | null = null;
  private arrived = false;
  private onPhase: (p: Phase) => void = () => {};

  constructor(private parts: Parts) {}

  play(stillSignedIn: StillSignedIn, onPhase: (p: Phase) => void): Promise<Outcome> {
    if (this.finish) return Promise.resolve("unavailable");
    this.onPhase = onPhase;
    this.arrived = false;
    const result = new Promise<Outcome>((resolve) => {
      this.finish = resolve;
    });
    onPhase("walking");
    this.parts.camera.take();
    this.timeline = this.entranceTimeline(stillSignedIn);
    return result;
  }

  private entranceTimeline(stillSignedIn: StillSignedIn) {
    const { camera, doors, invalidate } = this.parts;
    const panel = this.parts.panel();
    this.panel = panel;
    let answer: Promise<boolean> = Promise.resolve(true);

    const tl = gsap.timeline({ onUpdate: invalidate, onComplete: () => this.arrive() });
    if (panel) tl.to(panel, { autoAlpha: 0, y: 10, duration: 0.7, ease: "power2.out" }, 0);

    // Up the path. The eye lifts to the sign, wanders a touch, and settles on the doors.
    tl.add(camera.walkTo(THRESHOLD_Z, { duration: APPROACH }), WALK_AT)
      .add(camera.openLens(1, APPROACH * 0.85), WALK_AT)
      .add(camera.look({ yaw: 0.016, pitch: 0.03 }, APPROACH * 0.45), WALK_AT)
      .add(camera.look({ yaw: -0.01, pitch: 0.012 }, APPROACH * 0.35), WALK_AT + APPROACH * 0.45)
      .add(camera.look({ yaw: 0, pitch: 0 }, APPROACH * 0.2), WALK_AT + APPROACH * 0.8)
      .call(() => void (answer = withDeadline(stillSignedIn())), [], WALK_AT + APPROACH * 0.6);

    // The doors open for a reader who is still signed in, and only then.
    const door = WALK_AT + APPROACH;
    tl.addPause(door, () => {
      void answer.then((yes) => {
        if (this.timeline !== tl) return;
        if (yes) tl.play();
        else this.retreat();
      });
    });
    tl.to(doors.left.rotation, { y: OPEN, duration: 1.8, ease: "power2.inOut" }, door + 0.02)
      .to(doors.right.rotation, { y: -OPEN, duration: 1.8, ease: "power2.inOut" }, door + 0.1)
      .add(camera.walkTo(HALL_Z, { duration: 3, gait: 0.8 }), door + 0.9);
    return tl;
  }

  /** Straight to the end, behind the veil. */
  skip() {
    if (!this.finish) return;
    this.timeline?.kill();
    this.timeline = gsap.timeline({ onComplete: () => this.arrive() });
    if (this.parts.veil) this.timeline.to(this.parts.veil, { autoAlpha: 1, duration: 0.35 });
  }

  /** The session ended on the way: doors shut, back to where the login page stands. */
  retreat() {
    if (!this.finish) return;
    const { camera, doors, veil, invalidate } = this.parts;
    this.timeline?.kill();
    this.onPhase("returning");
    this.timeline = gsap
      .timeline({ onUpdate: invalidate, onComplete: () => this.end("signed-out") })
      .to([doors.left.rotation, doors.right.rotation], { y: 0, duration: 0.6, ease: "power2.inOut" }, 0)
      .add(camera.walkTo(EYE.z, { duration: 2.4, ease: "power2.inOut", gait: 0 }), 0)
      .add(camera.openLens(0, 2.4), 0)
      .add(camera.look({ yaw: 0, pitch: 0 }, 1), 0);
    if (veil) this.timeline.to(veil, { autoAlpha: 0, duration: 0.4 }, 0);
  }

  private arrive() {
    if (this.panel) gsap.set(this.panel, { autoAlpha: 0 }); // also after a skipped walk
    this.arrived = true;
    this.onPhase("arrived");
    this.end("arrived");
  }

  private end(outcome: Outcome) {
    const finish = this.finish;
    this.finish = null;
    finish?.(outcome);
  }

  /** Put everything back as the login page expects it. */
  dispose() {
    const { camera, doors, veil } = this.parts;
    this.timeline?.kill();
    this.timeline = null;
    camera.release();
    doors.left.rotation.y = doors.right.rotation.y = 0;
    // After the walk the login page is still there for a moment, and its card would flash up over the hall.
    // CardPanel brings it back when that page is shown again.
    if (this.panel && !this.arrived) gsap.set(this.panel, { clearProps: "all" });
    if (veil) gsap.to(veil, { autoAlpha: 0, duration: 0.5, clearProps: "all", overwrite: true });
    this.end("unavailable"); // whoever is waiting goes on without the walk
  }
}

/** A slow network must not leave the reader at the door; the next page checks the session itself. */
function withDeadline(answer: Promise<boolean>) {
  return Promise.race([answer, new Promise<boolean>((r) => setTimeout(r, ANSWER_MS, true))]);
}
