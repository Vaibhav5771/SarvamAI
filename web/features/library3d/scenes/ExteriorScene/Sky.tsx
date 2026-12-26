"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";

import type { ExteriorTextures } from "./assets";

const RAD = Math.PI / 180;

/** The photographed evening sky: a sharp slice in view, the whole of it for reflections. */
export function Sky({ textures: { sky, skyAll } }: { textures: ExteriorTextures }) {
  const get = useThree((s) => s.get);

  useEffect(() => {
    const { scene, invalidate } = get();
    scene.environment = skyAll;
    scene.environmentIntensity = 1.3;
    invalidate();
    return () => {
      scene.environment = null;
    };
  }, [get, skyAll]);

  // The slice covers 75° either side of the door, from 62° up to just below the horizon (pack.cjs).
  const dome = useMemo(() => {
    const g = new THREE.SphereGeometry(300, 60, 24, 195 * RAD, 150 * RAD, 28 * RAD, (1451 / 8192) * 360 * RAD);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    return g;
  }, []);

  return (
    <mesh geometry={dome} renderOrder={-1}>
      <meshBasicMaterial map={sky} side={THREE.BackSide} toneMapped={false} fog={false} depthWrite={false} />
    </mesh>
  );
}
