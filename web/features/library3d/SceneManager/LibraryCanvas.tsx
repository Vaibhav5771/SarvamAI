"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import * as THREE from "three";

import { EntranceStage } from "../AnimationController/EntranceStage";
import { ExteriorCamera } from "../CameraController/ExteriorCamera";
import { EYE } from "../CameraController/framing";
import { InteriorCamera, type InteriorCameraProps } from "../CameraController/InteriorCamera";
import { EXTERIOR_URLS } from "../scenes/ExteriorScene/assets";
import { ExteriorScene } from "../scenes/ExteriorScene/ExteriorScene";
import { INTERIOR_URLS } from "../scenes/InteriorScene/assets";
import { InteriorScene, type InteriorSceneProps } from "../scenes/InteriorScene/InteriorScene";
import { opening } from "./opening";

// Set here, after drei has been loaded: its own useProgress takes the same place, and its total grows on the way.
opening.expect([...EXTERIOR_URLS, ...INTERIOR_URLS]);
THREE.DefaultLoadingManager.onProgress = opening.arrived;

/** Tells the page once the finished scene has really been drawn. */
function Drawn({ onDrawn }: { onDrawn: () => void }) {
  const frames = useRef(0);
  useFrame(({ invalidate }) => {
    if (frames.current > 2) return;
    if (++frames.current === 3) onDrawn();
    else invalidate();
  });
  return null;
}

/** Sharp on small screens, but never more than about four million pixels to redraw. */
const sharpness = (small: boolean) => Math.min(small ? 2 : 1.75, Math.sqrt(4e6 / (innerWidth * innerHeight)));

type Props = Omit<InteriorCameraProps, "still"> &
  Omit<InteriorSceneProps, "chosen" | "door"> & {
    /** the reader is in the hall, not at the login page or walking up to the doors */
    inside: boolean;
    onDrawn: () => void;
    onLost: () => void;
  };

/** The whole library, grounds and hall together. Only the camera's owner changes at the doors. */
export default function LibraryCanvas({ inside, onDrawn, onLost, target, desk, atDesk, atFront, brought, atSolar, solarHere, solar, listening, skipping, onStood, onWorn, trip, onArrive, onLook, highlighted, door, reading, pointed, book, own, open, guide, onHover, onSelect, onPoint, onPick }: Props) {
  const small = Math.min(screen.width, screen.height) < 700;
  const [max, setMax] = useState(() => sharpness(small));
  useEffect(() => {
    const onResize = () => setMax(sharpness(small));
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, [small]);
  return (
    <Canvas
      frameloop="demand"
      dpr={[Math.min(desk !== null || atFront || atSolar ? 1.75 : 1, max), max]} // things are close at the desks: finer than a plain screen asks for
      gl={{ antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true, toneMapping: THREE.ACESFilmicToneMapping }}
      camera={{ position: [EYE.x, EYE.y, EYE.z] }}
      onCreated={({ gl, invalidate }) => {
        gl.toneMappingExposure = 0.92;
        gl.domElement.addEventListener("webglcontextlost", onLost);
        gl.domElement.addEventListener("webglcontextrestored", () => {
          invalidate();
          onDrawn();
        });
      }}
    >
      {!inside && <ExteriorCamera />}
      <Suspense fallback={null}>
        <ExteriorScene detail={small ? "low" : "high"} />
        <InteriorScene
          highlighted={highlighted}
          desk={desk}
          atDesk={atDesk}
          atFront={atFront}
          brought={brought}
          atSolar={atSolar}
          solarHere={solarHere}
          solar={solar}
          listening={listening}
          skipping={skipping}
          onWorn={onWorn}
          chosen={target?.id ?? null}
          door={door}
          reading={reading}
          pointed={pointed}
          book={book}
          own={own}
          open={open}
          guide={guide}
          onHover={onHover}
          onSelect={onSelect}
          onPoint={onPoint}
          onPick={onPick}
        />
        {inside ? <InteriorCamera still={book !== null || atFront || atSolar} atFront={atFront} atSolar={atSolar} target={target} desk={desk} listening={listening} skipping={skipping} door={door} trip={trip} onArrive={onArrive} onLook={onLook} onStood={onStood} /> : <EntranceStage />}
        <Drawn onDrawn={onDrawn} />
      </Suspense>
    </Canvas>
  );
}
