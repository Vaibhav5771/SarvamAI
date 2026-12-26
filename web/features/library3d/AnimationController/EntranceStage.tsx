"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { PerspectiveCamera } from "three";

import { CameraController } from "../CameraController/CameraController";
import { AnimationController } from "./AnimationController";
import { entrance } from "./entrance";

/** Offers the walk to the page. Mount it beside ExteriorScene, inside the same
    Suspense, and after ExteriorCamera, whose position it overrides while walking. */
export function EntranceStage() {
  const get = useThree((s) => s.get);
  const controller = useRef<CameraController | null>(null);

  useLayoutEffect(() => {
    const { camera, scene, invalidate } = get();
    const left = scene.getObjectByName("DoorLeft");
    const right = scene.getObjectByName("DoorRight");
    if (!(camera instanceof PerspectiveCamera) || !left || !right) return;
    const walker = new CameraController(camera);
    const animation = new AnimationController({
      camera: walker,
      doors: { left, right },
      panel: () =>
        [...document.querySelectorAll<HTMLElement>("[data-entrance-panel] [data-entrance-card]")].find((e) => e.checkVisibility()) ?? null,
      veil: document.querySelector<HTMLElement>("[data-entrance-veil]"),
      invalidate,
    });
    controller.current = walker;
    const detach = entrance.attach(animation);
    return () => {
      detach();
      animation.dispose();
      controller.current = null;
    };
  }, [get]);

  useFrame(({ size }) => controller.current?.apply(size.width, size.height));

  return null;
}
