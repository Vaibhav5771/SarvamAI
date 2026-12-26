"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import { PerspectiveCamera } from "three";

import { EYE, frameExterior } from "./framing";

/** Stands the reader on the path and lets them lean a little with the pointer. */
export function ExteriorCamera() {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const lean = useRef({ x: 0, y: 0 });

  useLayoutEffect(() => {
    const camera = get().camera;
    if (!(camera instanceof PerspectiveCamera)) return;
    const f = frameExterior(size.width, size.height);
    camera.fov = f.fov;
    camera.near = 0.3;
    camera.far = 400;
    camera.rotation.set(0, 0, 0);
    camera.setViewOffset(size.width, size.height, f.offsetX, f.offsetY, size.width, size.height);
    invalidate();
  }, [get, size, invalidate]);

  useEffect(() => {
    if (!matchMedia("(prefers-reduced-motion: no-preference) and (pointer: fine)").matches) return;
    const onMove = (e: PointerEvent) => {
      lean.current = { x: (e.clientX / innerWidth - 0.5) * 0.9, y: (0.5 - e.clientY / innerHeight) * 0.24 };
      invalidate();
    };
    addEventListener("pointermove", onMove, { passive: true });
    return () => removeEventListener("pointermove", onMove);
  }, [invalidate]);

  // The canvas only draws on demand: ease toward the pointer, then go idle.
  useFrame(({ camera }, dt) => {
    const k = 1 - Math.exp(-3.2 * Math.min(dt, 0.05));
    const dx = EYE.x + lean.current.x - camera.position.x;
    const dy = EYE.y + lean.current.y - camera.position.y;
    camera.position.set(camera.position.x + dx * k, camera.position.y + dy * k, EYE.z);
    if (Math.abs(dx) + Math.abs(dy) > 0.002) invalidate();
  });

  return null;
}
