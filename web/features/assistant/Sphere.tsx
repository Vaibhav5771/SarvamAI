"use client";

import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { cn } from "@/lib/utils";

import type { CallEngine } from "./engine";
import { ballFragment, ballVertex, glassFragment, glassVertex, haloFragment, haloVertex } from "./sphereShader";

export type SphereState = "idle" | "connecting" | "listening" | "hearing" | "thinking" | "speaking" | "muted";

type Look = {
  colours: [string, string, string]; // tokens in globals.css
  size: number;
  speed: number;
  /** how far the surface moves at rest, and how much more at full voice */
  swell: number;
  voice: number;
  fine: number;
  twist: number;
  glow: number;
  grey: number;
};
const LOOKS: Record<SphereState, Look> = {
  idle: { colours: ["violet", "blue", "magenta"], size: 0.9, speed: 0.22, swell: 0.05, voice: 0, fine: 0, twist: 0.3, glow: 0.4, grey: 0 },
  connecting: { colours: ["blue", "violet", "cyan"], size: 0.86, speed: 0.9, swell: 0.06, voice: 0, fine: 0.2, twist: 1, glow: 0.45, grey: 0 },
  listening: { colours: ["blue", "cyan", "violet"], size: 0.96, speed: 0.36, swell: 0.055, voice: 0.12, fine: 0.3, twist: 0.3, glow: 0.6, grey: 0 },
  hearing: { colours: ["blue", "cyan", "violet"], size: 1, speed: 0.75, swell: 0.06, voice: 0.26, fine: 0.55, twist: 0.4, glow: 0.8, grey: 0 },
  thinking: { colours: ["violet", "magenta", "cyan"], size: 0.8, speed: 1.9, swell: 0.1, voice: 0, fine: 0.15, twist: 2.6, glow: 0.55, grey: 0 },
  speaking: { colours: ["magenta", "coral", "blue"], size: 0.98, speed: 0.7, swell: 0.06, voice: 0.24, fine: 0.2, twist: 0.6, glow: 1, grey: 0 },
  muted: { colours: ["violet", "blue", "cyan"], size: 0.86, speed: 0.06, swell: 0.02, voice: 0, fine: 0, twist: 0.2, glow: 0.12, grey: 0.85 },
};

/** What the ball moves to. */
export type Sound = Pick<CallEngine, "levels" | "cuts">;
type Props = { state: SphereState; engine: Sound; className?: string };

const loudest = (state: SphereState, engine: Sound) => {
  const { mic, voice } = engine.levels();
  return state === "speaking" ? voice : state === "listening" || state === "hearing" ? mic : 0;
};

function Ball({ state, engine, calm, give = 1 }: Props & { calm: boolean; /** how much it gives way to a voice */ give?: number }) {
  const ball = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const { colours, inside, around } = useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    const colour = (name: string) => new THREE.Color(css.getPropertyValue(`--sphere-${name}`).trim());
    const colours = Object.fromEntries(["cyan", "blue", "violet", "magenta", "coral"].map((n) => [n, colour(n)]));
    const [a, b, c] = LOOKS.idle.colours.map((n) => ({ value: colours[n].clone() }));
    const [uFlow, uGrey] = [{ value: 0 }, { value: 0 }];
    return {
      colours,
      inside: { uA: a, uB: b, uC: c, uFlow, uGrey, uDeep: { value: colour("deep") }, uSwell: { value: 0 }, uFine: { value: 0 }, uTwist: { value: 0 }, uLight: { value: 0 } },
      around: { uA: a, uB: b, uC: c, uFlow, uGrey, uGlow: { value: 0 }, uWaves: { value: 0 }, uRadius: { value: 0.9 }, uRipple: { value: 0 } },
    };
  }, []);
  // What moves from frame to frame: the shader's numbers live in the material, and these are its springs.
  const now = useRef({ level: 0, size: 0.6, speed: 0, push: 0, cuts: engine.cuts });

  useFrame((_, dt) => {
    const mesh = ball.current;
    const ring = halo.current;
    if (!mesh || !ring) return;
    const step = Math.min(dt, 0.05);
    const look = LOOKS[state];
    const s = now.current;
    const u = (mesh.material as THREE.ShaderMaterial).uniforms;
    const h = (ring.material as THREE.ShaderMaterial).uniforms;
    const ease = (rate: number) => 1 - Math.exp(-rate * step);

    const heard = loudest(state, engine);
    s.level += (heard - s.level) * ease(heard > s.level ? 26 : 9); // quick to rise, slow to fall, as a voice is
    s.speed += (look.speed * (1 + s.level) - s.speed) * ease(4);
    const k = ease(3.2);
    (["uA", "uB", "uC"] as const).forEach((name, i) => (u[name].value as THREE.Color).lerp(colours[look.colours[i]], k));
    u.uGrey.value += (look.grey - u.uGrey.value) * k;
    u.uLight.value += (s.level - u.uLight.value) * ease(18);
    h.uGlow.value += (look.glow * (1 + s.level * 0.8) - h.uGlow.value) * ease(6);
    if (calm) {
      mesh.scale.setScalar(0.92);
      return;
    }

    if (engine.cuts !== s.cuts) {
      s.cuts = engine.cuts;
      s.push = -5; // cut off: it flinches, and springs back
    }
    const breath = state === "idle" || state === "listening" ? 0.018 * Math.sin(performance.now() / 900) : 0;
    const goal = look.size + breath + (state === "speaking" ? 0.2 : 0.09) * s.level * give;
    s.push += ((goal - s.size) * 190 - s.push * 15) * step;
    s.size += s.push * step;

    u.uFlow.value += s.speed * step;
    u.uFine.value += (look.fine - u.uFine.value) * k;
    u.uTwist.value += (look.twist - u.uTwist.value) * k;
    u.uSwell.value += (look.swell + look.voice * s.level * give - u.uSwell.value) * ease(14);
    h.uWaves.value += ((state === "speaking" ? Math.min(1, s.level * 1.6) : 0) - h.uWaves.value) * ease(8);
    h.uRipple.value += step * 9;
    h.uRadius.value = s.size;
    const squash = Math.max(-0.12, Math.min(0.12, s.push * 0.03));
    mesh.scale.set(s.size * (1 - squash), s.size * (1 + squash), s.size);
  });

  return (
    <>
      <mesh ref={halo} position={[0, 0, -0.6]}>
        <planeGeometry args={[3.6, 3.6]} />
        <shaderMaterial uniforms={around} vertexShader={haloVertex} fragmentShader={haloFragment} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={ball}>
        <icosahedronGeometry args={[1, 40]} />
        <shaderMaterial uniforms={inside} vertexShader={ballVertex} fragmentShader={ballFragment} transparent toneMapped={false} />
      </mesh>
    </>
  );
}

/** What a glass ball around it mirrors: a picture of the room, and how far the reader has turned in it. */
export type Glass = { picture: string; turn?: () => number };
/** The glass's radius, where the ball's is about 1. */
export const GLASS = 1.22;
const INSIDE = 0.94;
const HELD = 0.55; // in the glass, the most a loud voice moves the ball: it never touches

/** The room as the glass shows it: small and soft, as its sharp lines would only glitter there. */
function softened(picture: CanvasImageSource) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [128, 64];
  const c = canvas.getContext("2d");
  if (c) {
    c.filter = "blur(1.5px)";
    c.drawImage(picture, 0, 0, 128, 64);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

/** The ball in a clear glass one, as the hall's guide has it. `room` is the picture it mirrors, all around, and `turn`
    how far the reader has turned in it, where this canvas's own camera doesn't. */
export function Globe({ room, turn, ...ball }: Props & { calm: boolean; room: CanvasImageSource; turn?: () => number }) {
  const glass = useRef<THREE.ShaderMaterial>(null);
  const around = useMemo(() => softened(room), [room]);
  useEffect(() => () => around.dispose(), [around]);
  const uniforms = useMemo(() => ({ around: { value: around }, uTurn: { value: 0 } }), [around]);
  useFrame(() => {
    if (glass.current && turn) glass.current.uniforms.uTurn.value = turn();
  });
  return (
    <>
      <group scale={INSIDE}>
        <Ball {...ball} give={HELD} />
      </group>
      <mesh renderOrder={3}>
        <sphereGeometry args={[GLASS, 96, 64]} />
        <shaderMaterial ref={glass} uniforms={uniforms} vertexShader={glassVertex} fragmentShader={glassFragment} transparent premultipliedAlpha depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}

function GlobeInRoom({ picture, ...rest }: Props & Glass & { calm: boolean }) {
  const { image } = useLoader(THREE.TextureLoader, picture);
  return <Globe room={image as HTMLImageElement} {...rest} />;
}

/** For a browser that can't draw the real one: the same colours, growing with the sound. */
function PlainSphere({ state, engine }: Props) {
  const self = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      if (self.current) self.current.style.scale = String(0.8 + 0.2 * loudest(state, engine));
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [state, engine]);
  const [a, b, c] = LOOKS[state].colours.map((n) => `var(--sphere-${n})`);
  return (
    <span
      ref={self}
      className={cn("absolute inset-[18%] rounded-full", state === "muted" && "grayscale")}
      style={{ background: `radial-gradient(circle at 32% 28%, ${c}, ${b} 45%, ${a} 80%)`, boxShadow: `0 0 3rem ${b}` }}
    />
  );
}

class OrPlain extends Component<{ plain: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.plain : this.props.children;
  }
}

const canDraw = () => {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
};

/** Smriti, as something to look at while talking. Only ever decoration: the state is always said in words beside it. */
export default function Sphere({ state, engine, className, glass, asleep }: Props & { /** out of sight: nothing is drawn */ asleep?: boolean; /** put it in a glass ball */ glass?: Glass }) {
  const [drawable] = useState(canDraw);
  const [calm] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const plain = <PlainSphere state={state} engine={engine} />;
  return (
    <span aria-hidden className={cn("pointer-events-none relative block", className)} data-sphere={state}>
      {drawable ? (
        <OrPlain plain={plain}>
          {/* The camera leaves the ball room for its waves. */}
          <Canvas frameloop={asleep ? "never" : "always"} dpr={[1, 2]} camera={{ position: [0, 0, 5.2], fov: 38 }} gl={{ alpha: true, antialias: true }}>
            {glass ? <GlobeInRoom state={state} engine={engine} calm={calm} {...glass} /> : <Ball state={state} engine={engine} calm={calm} />}
          </Canvas>
        </OrPlain>
      ) : (
        plain
      )}
    </span>
  );
}
