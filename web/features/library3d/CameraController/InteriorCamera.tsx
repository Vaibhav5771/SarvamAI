"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useRef } from "react";
import { MathUtils, PerspectiveCamera, Vector2 } from "three";

import hall from "../data/interior.json" with { type: "json" };
import { STANDS } from "../scenes/FrontDeskScene/frontDesk";
import { type Eye, type Place, PLACES, seatedEye, sittingDown, TIMES } from "../scenes/AudiobookScene/desk";
import { solarEye } from "../scenes/SolarScene/eye";
import { doorSpot, entranceSpot, EYE_HEIGHT, type Genre, headingTo, lens, READING_TILT, shortWay, solarSpot, tiltAt, viewingSpot, walkBetween } from "./hall";

const PACE = 2.4; // metres a second
const CADENCE = 1.85; // footsteps a second
const AHEAD = 1.2; // metres down the path where the eyes rest while walking
const MAX_TILT = 0.62;
const GLANCE = 0.36;
const NEAR = 0.1;
const CLOSE = 0.02; // the headphones come past the face

const FRONT = { spot: new Vector2(STANDS.x, STANDS.z), heading: 0, tilt: STANDS.tilt };

/** Listening to a book at the desk: sitting down to it, listening, or getting up again. */
export type Listening = "in" | "on" | "out" | null;

export type InteriorCameraProps = {
  /** they walk to this listening desk instead of a cabinet; its place in DESKS */
  desk: number | null;
  /** or to the front desk */
  atFront: boolean;
  /** or to the solar system, where solarEye takes over */
  atSolar: boolean;
  listening: Listening;
  /** they want to be there at once: the walk and the sitting down end where they would have */
  skipping: boolean;
  /** they stand behind the chairs again */
  onStood: () => void;
  /** the cabinet to walk to; null is the view from the entrance */
  target: Genre | null;
  /** the door of it they opened, counted from the left: they step up to it */
  door: number | null;
  /** counts the reader's choices: a new number sets out again, even to the same place */
  trip: number;
  /** the reader's eyes are on the book in their hands, so they don't look around */
  still: boolean;
  onArrive: () => void;
  /** the reader turned their head themselves */
  onLook: () => void;
};

/** The reader's own eyes in the lobby: walks to a cabinet, and looks around by dragging or with the arrow keys.
    It takes over exactly where AnimationController's walk through the doors ends, so nothing jumps. */
export function InteriorCamera({ target, door, desk, atFront, atSolar, listening, skipping, trip, still, onArrive, onLook, onStood }: InteriorCameraProps) {
  const get = useThree((s) => s.get);
  // Plain numbers, so GSAP can tween them.
  const pose = useRef({ x: hall.stand.x, z: hall.stand.z, yaw: 0, pitch: 0, gait: 0, steps: 0 });
  const walking = useRef(false);
  const walk = useRef<gsap.core.Timeline | null>(null);
  const last = useRef<Genre | null>(null);
  /** from where they sat down, and how far they have */
  const seat = useRef<{ from: Eye | null; at: Place; s: number }>({ from: null, at: PLACES[0], s: 0 });
  const told = useRef({ still, onArrive, onLook, onStood });
  useLayoutEffect(() => {
    told.current = { still, onArrive, onLook, onStood };
  });

  useLayoutEffect(() => {
    const { camera, invalidate } = get();
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.clearViewOffset(); // the login page slides its picture beside the form
    camera.near = NEAR;
    camera.far = 400;
    camera.updateProjectionMatrix();
    invalidate();
  }, [get]);

  useEffect(() => {
    if (trip === 0) {
      told.current.onArrive(); // already standing at the entrance
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      // A glance at Smriti's stand, by the doors on the left, as she leaves it.
      const { invalidate } = get();
      const glance = gsap
        .timeline({ onUpdate: invalidate })
        .to(pose.current, { yaw: GLANCE, duration: 1, ease: "sine.inOut" }, 0.1)
        .to(pose.current, { yaw: 0, duration: 1.5, ease: "sine.inOut" }, 1.4);
      return () => void glance.kill();
    }
    const { size, invalidate } = get();
    const aspect = size.width / size.height;
    const p = pose.current;
    const from = new Vector2(p.x, p.z);
    const place = atFront ? FRONT : atSolar ? solarSpot() : desk === null ? null : PLACES[desk];
    const to = place ? place.spot.clone() : !target ? entranceSpot() : door === null ? viewingSpot(target, aspect) : doorSpot(target, door, aspect);
    const path = walkBetween(from, to);
    const length = path.getLength();
    const seconds = MathUtils.clamp(length / PACE, 1.5, 6);
    const startYaw = p.yaw;
    const endYaw = shortWay(startYaw, place ? place.heading : MathUtils.degToRad(target?.facing ?? 0));
    let wayYaw = startYaw;
    // A step or two before the same cabinet is taken with the eyes on its shelves.
    const stepping = target !== null && last.current === target && length < 3;
    last.current = target;
    const way = { t: 0 };

    gsap.killTweensOf(p); // a head still turning from the last drag
    walking.current = true;
    const tl = gsap
      .timeline({
        onUpdate: invalidate,
        onComplete: () => {
          walking.current = false;
          told.current.onArrive();
        },
      })
      .to(way, {
        t: 1,
        duration: seconds,
        ease: "power2.inOut",
        onUpdate: () => {
          const here = path.getPoint(way.t);
          p.x = here.x;
          p.z = here.y;
          // The eyes go where the feet go, and turn to the shelves on the way in.
          const ahead = path.getPoint(Math.min(1, way.t + AHEAD / length));
          if (!stepping && ahead.distanceTo(here) > 0.3) wayYaw = shortWay(wayYaw, headingTo(here, ahead.x, ahead.y));
          p.yaw = MathUtils.lerp(MathUtils.lerp(startYaw, wayYaw, MathUtils.smoothstep(way.t, 0, 0.35)), endYaw, MathUtils.smoothstep(way.t, stepping ? 0 : 0.45, 1));
        },
      })
      .to(p, { pitch: place ? place.tilt : !target ? 0 : door === null ? tiltAt(target, to, aspect) : READING_TILT, duration: seconds * 0.6, ease: "sine.inOut" }, 0)
      .to(p, { steps: `+=${seconds * CADENCE}`, duration: seconds, ease: "none" }, 0)
      .to(p, { gait: 1, duration: seconds * 0.3, ease: "sine.inOut" }, 0)
      .to(p, { gait: 0, duration: seconds * 0.35, ease: "sine.inOut" }, seconds * 0.65);
    walk.current = tl;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) tl.progress(1);
    invalidate();
    return () => void tl.kill();
  }, [get, target, desk, atFront, atSolar, door, trip]);

  useEffect(() => {
    if (skipping && walking.current) walk.current?.progress(1);
  }, [skipping]);

  // Into the chair and out of it again, from wherever they are on the way.
  useEffect(() => {
    if (listening !== "in" && listening !== "out") return;
    const { size, camera, invalidate } = get();
    const p = pose.current;
    const here = seat.current;
    const still = skipping || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let tween: gsap.core.Tween;
    if (listening === "in") {
      gsap.killTweensOf(p);
      if (desk !== null) here.at = PLACES[desk];
      here.from ??= { x: p.x, z: p.z, y: EYE_HEIGHT, yaw: p.yaw, pitch: p.pitch, fov: camera instanceof PerspectiveCamera ? camera.fov : lens(size.width / size.height) };
      tween = gsap.to(here, { s: 1, duration: still ? 0 : TIMES.sit * (1 - here.s), ease: "sine.inOut", onUpdate: invalidate });
    } else
      tween = gsap.to(here, {
        s: 0,
        duration: still ? 0 : TIMES.stand * here.s,
        delay: still ? 0 : TIMES.rise,
        ease: "sine.inOut",
        onUpdate: invalidate,
        onComplete: () => {
          here.from = null;
          told.current.onStood();
        },
      });
    invalidate();
    return () => void tween.kill();
  }, [get, desk, listening, skipping]);

  useEffect(() => {
    const { gl, invalidate } = get();
    const el = gl.domElement;
    const want = { yaw: 0, pitch: 0 };
    let last: { id: number; x: number; y: number } | null = null;
    let turning: gsap.core.Tween | null = null;

    const turn = (yaw: number, pitch: number) => {
      const p = pose.current;
      if (walking.current || told.current.still || seat.current.from) return;
      if (!turning?.parent) Object.assign(want, { yaw: p.yaw, pitch: p.pitch }); // at rest: start from where the head is
      want.yaw += yaw;
      want.pitch = MathUtils.clamp(want.pitch + pitch, -MAX_TILT, MAX_TILT);
      turning = gsap.to(p, { ...want, duration: 0.55, ease: "power3.out", overwrite: true, onUpdate: invalidate });
      told.current.onLook();
    };
    const down = (e: PointerEvent) => {
      if (last || e.button !== 0) return;
      last = { id: e.pointerId, x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (last?.id !== e.pointerId) return;
      const perPixel = MathUtils.degToRad(lens(el.clientWidth / el.clientHeight)) / el.clientHeight; // the picture stays under the finger
      const [dx, dy] = [e.clientX - last.x, e.clientY - last.y];
      if (dx || dy) turn(dx * perPixel, dy * perPixel);
      last = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (last?.id === e.pointerId) last = null;
    };
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return; // a menu may be using the arrows
      if (e.target instanceof Element && e.target.closest("input, textarea")) return; // and so does a line being typed
      const by = { ArrowLeft: [0.22, 0], ArrowRight: [-0.22, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
      if (!by) return;
      e.preventDefault();
      turn(by[0], by[1]);
    };
    el.style.touchAction = "none";
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    addEventListener("keydown", key);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      removeEventListener("keydown", key);
    };
  }, [get]);

  useFrame(({ camera, size }) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const { from, at, s } = seat.current;
    if (from) {
      const eye = sittingDown(at, from, seatedEye(at, size.width, size.height), s);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.rotation.set(eye.pitch, eye.yaw, 0, "YXZ");
      if (camera.fov !== eye.fov || camera.near !== CLOSE) {
        camera.fov = eye.fov;
        camera.near = CLOSE;
        camera.updateProjectionMatrix();
      }
      return;
    }
    const { x, z, yaw, pitch, gait, steps } = pose.current;
    const foot = steps * Math.PI;
    const sway = Math.sin(foot) * 0.018 * gait;
    camera.position.set(x + Math.cos(yaw) * sway, EYE_HEIGHT - Math.cos(foot * 2) * 0.02 * gait, z - Math.sin(yaw) * sway);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    const fov = lens(size.width / size.height);
    if (camera.fov !== fov || camera.near !== NEAR) {
      camera.fov = fov;
      camera.near = NEAR;
      camera.updateProjectionMatrix();
    }
    // At the solar system the eyes leave the feet behind.
    const { k, position, quaternion, fov: narrow, near, aside } = solarEye;
    if (k > 0) {
      camera.position.lerp(position, k);
      camera.quaternion.slerp(quaternion, k);
      camera.fov = MathUtils.lerp(fov, narrow, k);
      camera.near = MathUtils.lerp(NEAR, near, k);
      // The middle of what the panel leaves free is the middle of the picture.
      camera.setViewOffset(size.width, size.height, (aside.x / 2) * k, (aside.y / 2) * k, size.width, size.height);
    } else if (camera.view?.enabled) camera.clearViewOffset();
  });

  return null;
}
