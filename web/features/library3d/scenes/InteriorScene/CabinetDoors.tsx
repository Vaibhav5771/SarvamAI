"use client";

import { useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import type { Genre } from "../../CameraController/hall";
import hall from "../../data/interior.json" with { type: "json" };
import { doorsOf, HINGE_Z, LEAF, PULL, turnOf } from "./doors";

const STILE = 0.032;
const SHADOW = 0.2; // metres of floor a leaf darkens, side to side
const LAMPLIGHT = [1, 0.62, 0.33]; // what falls on a cabinet's front, by the bake

/** A bar of the frame, with the lobby's light on its corners like everything small in the hall. */
function bar(x0: number, x1: number, y0: number, y1: number, thick: number, z = 0, light = 1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, thick).translate((x0 + x1) / 2, (y0 + y1) / 2, z);
  const l = LAMPLIGHT.map((c) => Math.sqrt((c * light) / hall.vertexMax));
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => l).flat(), 3));
  return g;
}

/** One leaf, hinged at x = 0: a slim frame with a pull on both faces, its pane, and the shadow under it. */
function leafParts(w: number, h: number) {
  const bars = [
    bar(0, STILE, 0, h, LEAF), bar(w - STILE, w, 0, h, LEAF),
    bar(STILE, w - STILE, 0, 0.05, LEAF), bar(STILE, w - STILE, h - STILE, h, LEAF),
  ];
  if (h > 2.6) bars.push(bar(STILE, w - STILE, h * 0.46, h * 0.46 + STILE, LEAF)); // a tall pane needs a rail
  for (const s of [-1, 1]) bars.push(bar(w - 0.025, w - 0.013, 0.86, 1.14, PULL, (s * (LEAF + PULL)) / 2, 9)); // steel, brighter than the frame
  return {
    frame: mergeGeometries(bars),
    pane: new THREE.PlaneGeometry(w - 2 * STILE, h - 0.05 - STILE).translate(w / 2, (h + 0.05 - STILE) / 2, 0),
    shadow: new THREE.PlaneGeometry(w + 0.06, SHADOW).rotateX(-Math.PI / 2).translate(w / 2, 0, 0),
  };
}

type Props = {
  genre: Genre;
  frame: THREE.Material;
  glass: THREE.Material;
  shadow: THREE.Material;
  /** the one door that stands open, counted from the left; null shuts them all */
  door: number | null;
};

/** The pairs of glazed doors on a cabinet. Every leaf is one shared shape, drawn once per hinge. */
export function CabinetDoors({ genre, frame, glass, shadow, door }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const doors = useMemo(() => doorsOf(genre), [genre]);
  const parts = useMemo(() => leafParts(doors.width, doors.height), [doors]);
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts]);

  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const swing = useMemo(() => {
    const leaves = doors.leaves.map(() => ({ open: 0 }));
    const m = new THREE.Matrix4();
    const hang = () => {
      doors.leaves.forEach((leaf, i) => {
        meshes.current.forEach((mesh, part) => {
          m.makeRotationY(turnOf(leaf, leaves[i].open)).setPosition(leaf.x, part === 2 ? 0.006 : doors.foot, HINGE_Z);
          mesh?.setMatrixAt(i, m);
        });
      });
      for (const mesh of meshes.current) if (mesh) mesh.instanceMatrix.needsUpdate = true;
    };
    return { leaves, hang };
  }, [doors]);
  useLayoutEffect(() => {
    swing.hang();
    invalidate();
  }, [swing, invalidate]);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tl = gsap.timeline({
      onUpdate: () => {
        swing.hang();
        invalidate();
      },
    });
    doors.leaves.forEach((leaf, i) => {
      const opens = leaf.door === door;
      tl.to(swing.leaves[i], { open: opens ? 1 : 0, duration: opens ? 1.4 : 0.9, ease: opens ? "power2.inOut" : "power2.out" }, 0);
    });
    if (still) tl.progress(1);
    return () => void tl.kill();
  }, [door, doors, swing, invalidate]);

  const n = doors.leaves.length;
  return (
    <>
      {([[parts.frame, frame, 0], [parts.pane, glass, 1.5], [parts.shadow, shadow, 1]] as const).map(([geometry, material, order], i) => (
        <instancedMesh
          key={i}
          ref={(mesh) => {
            meshes.current[i] = mesh;
          }}
          args={[geometry, material, n]}
          renderOrder={order}
          frustumCulled={false}
        />
      ))}
    </>
  );
}
