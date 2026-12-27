"use client";

import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { Globe, GLASS, type Sound } from "@/features/assistant/Sphere";

import hall from "../../data/interior.json" with { type: "json" };
import { contactShadow, join, lit } from "../AudiobookScene/models";
import type { InteriorTextures } from "./assets";
import { bendOver, COMING, HOVER, RADIUS, sight, STAND_TOP, WAITING } from "./guide";
import { guideLooks } from "./looks";

const DRAG = 6; // pixels: more than this was looking around, not a click
const REACH = 0.7; // metres before the eyes where she ends, nearer than any cabinet or its open door
const SILENT: Sound = { levels: () => ({ mic: 0, voice: 0 }), cuts: 0 };

/** A slim black stem from a round foot to a shallow cup, in metres from the floor. */
const STEM = [
  [0.0001, 0], [0.188, 0], [0.194, 0.005], [0.19, 0.016], [0.15, 0.022], [0.085, 0.034], [0.05, 0.075], [0.034, 0.18], [0.027, 0.4],
  [0.028, 0.62], [0.037, 0.78], [0.06, 0.89], [0.098, 0.962], [0.13, 0.992], [0.134, STAND_TOP], [0.128, 1.004], [0.116, 0.998], [0.06, 0.972], [0.0001, 0.964],
];

function standModel() {
  const outline = new THREE.CatmullRomCurve3(STEM.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, "centripetal").getPoints(220);
  const stem = new THREE.LatheGeometry(outline.map((p) => new THREE.Vector2(Math.max(0.0001, p.x), Math.max(0, p.y))), 128);
  const ring = (r: number, thick: number, tall: number) => new THREE.TorusGeometry(r, thick, 20, 160).rotateX(Math.PI / 2).scale(1, tall, 1);
  return {
    black: lit(stem, 1.3, 0.05),
    metal: join([lit(ring(0.158, 0.0026, 1.5), 1.2)]),
    light: join([ring(0.121, 0.0026, 1).translate(0, 1.002, 0), ring(0.192, 0.0016, 1).translate(0, 0.012, 0)].map((g) => g.toNonIndexed())),
  };
}

/** Light without a source of its own: added to what is behind it. `beam` fades upward, otherwise it is a pool on the floor. */
const glow = (colour: string, strength: number, beam: boolean) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { colour: { value: new THREE.Color(colour) }, strength: { value: strength } },
    vertexShader: "varying vec2 vUv; varying vec3 vN, vP; void main(){ vUv = uv; vec4 e = modelViewMatrix * vec4(position, 1.); vP = e.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * e; }",
    fragmentShader: /* glsl */ `
      uniform vec3 colour; uniform float strength; varying vec2 vUv; varying vec3 vN, vP;
      void main(){
        float a = ${beam ? "pow(1. - vUv.y, 1.6) * pow(abs(dot(normalize(vN), normalize(vP))), 1.5)" : "pow(max(0., 1. - 2. * length(vUv - .5)), 2.2)"};
        gl_FragColor = vec4(colour * strength * a, 1.);
        #include <colorspace_fragment>
      }`,
  });

/** How much of the page's Sphere its glass fills: its camera stands 5.2 away, with a lens of 38 degrees. */
const SHARE = GLASS / Math.sqrt(5.2 ** 2 - GLASS ** 2) / Math.tan(THREE.MathUtils.degToRad(19));

export type Guide = {
  /** the reader is in the hall and wants her: she leaves the stand and comes to them. Otherwise she goes back to it */
  wanted: boolean;
  /** they clicked her on her stand */
  onCall: () => void;
  /** where in the page she floats from then on */
  goal: () => DOMRect | null;
  /** she is there, and the page draws her from now on */
  onCome: () => void;
};

/** Where Smriti waits for somebody to come in: a stand to the left of the doors, and the globe over it. */
export function GuideStand({ textures, wanted, goal, onCome, onCall, onHover }: Guide & { textures: InteriorTextures; onHover: (id: string | null) => void }) {
  const get = useThree((s) => s.get);
  const things = useMemo(() => ({ model: standModel(), shadow: contactShadow(), beam: glow("#5a5cff", 0.55, true), pool: glow("#5b4dff", 0.16, false) }), []);
  const looks = useMemo(() => guideLooks(textures), [textures]);
  const globe = useRef<THREE.Group>(null);
  /** from the stand (0) to the reader (1); `gone` is when the page draws her instead */
  const way = useRef({ t: 0, gone: false, met: false });
  const told = useRef(onCome);
  useEffect(() => {
    told.current = onCome;
  });

  useEffect(() => {
    const { invalidate } = get();
    const here = way.current;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!wanted) {
      here.gone = false;
      invalidate();
      const back = gsap.to(here, { t: 0, duration: still ? 0 : COMING.fly * here.t, ease: "power2.inOut", onUpdate: invalidate });
      return () => void back.kill();
    }
    let last: gsap.core.Tween | null = null;
    const tween = gsap.to(here, {
      t: 1,
      delay: still || here.met ? 0 : COMING.wait,
      duration: still ? 0 : COMING.fly * (1 - here.t),
      ease: "power2.inOut",
      onUpdate: invalidate,
      onComplete: () => {
        here.met = true;
        told.current();
        // The page's own globe takes a moment to draw: this one stays until then.
        last = gsap.delayedCall(still ? 0 : 0.35, () => {
          here.gone = true;
          invalidate();
        });
      },
    });
    invalidate();
    return () => {
      tween.kill();
      last?.kill();
    };
  }, [wanted, get]);

  const v = useMemo(() => ({ from: new THREE.Vector3(WAITING.x, WAITING.y, WAITING.z), over: new THREE.Vector3(), to: new THREE.Vector3() }), []);
  useFrame(({ camera, size, clock }) => {
    sight.x = camera.position.x;
    sight.z = camera.position.z;
    sight.yaw = camera.rotation.y;
    const self = globe.current;
    if (!self || !(camera instanceof THREE.PerspectiveCamera)) return;
    const { t, gone } = way.current;
    self.visible = !gone;
    if (gone) return;
    self.quaternion.copy(camera.quaternion);
    self.position.copy(v.from).y += 0.012 * Math.sin(clock.elapsedTime * 1.6) * (1 - t);
    self.scale.setScalar(RADIUS / GLASS);
    const box = t > 0 ? goal() : null;
    if (!box) return;
    // As far before the eyes as makes her the size she will have in the page.
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const full = (RADIUS * size.height) / 2 / half / ((box.height / 2) * SHARE);
    const away = Math.min(full, REACH); // nearer, and as much smaller, she looks the same
    self.scale.multiplyScalar(1 - t + (t * away) / full);
    v.to.set((((box.left + box.width / 2) / size.width) * 2 - 1) * half * camera.aspect * away, (1 - ((box.top + box.height / 2) / size.height) * 2) * half * away, -away);
    v.to.applyQuaternion(camera.quaternion).add(camera.position);
    v.over.copy(v.from).lerp(v.to, 0.35).y = bendOver(v.from, v.to);
    const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
    self.position.set(a * v.from.x + b * v.over.x + c * v.to.x, a * self.position.y + b * v.over.y + c * v.to.y, a * v.from.z + b * v.over.z + c * v.to.z);
  });

  const { model } = things;
  return (
    <>
      <group position={[hall.guide.x, hall.room.floor, hall.guide.z]}>
        <mesh geometry={model.black} material={looks.black} />
        {/* Unseen, but still hit: a click on her or the stand calls her. */}
        {!wanted && (
          <mesh
            visible={false}
            position-y={HOVER / 2 + 0.1}
            onPointerMove={(e: ThreeEvent<PointerEvent>) => {
              e.stopPropagation();
              if (e.pointerType === "mouse" && e.buttons === 0) onHover("guide");
            }}
            onPointerOut={() => onHover(null)}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              e.stopPropagation();
              if (e.delta > DRAG) return;
              onHover(null);
              onCall();
            }}
          >
            <boxGeometry args={[0.42, HOVER + 0.2, 0.42]} />
          </mesh>
        )}
        {/* It holds on to nothing. */}
        <mesh geometry={model.metal} material={looks.metal} position-y={STAND_TOP + 0.05} rotation-z={0.05} rotation-x={0.03} />
        <mesh geometry={model.light}>
          <meshBasicMaterial color="#8f9bff" toneMapped={false} />
        </mesh>
        <mesh material={things.beam} position-y={STAND_TOP + 0.1} renderOrder={1}>
          <cylinderGeometry args={[0.16, 0.112, 0.2, 96, 1, true]} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.002} material={things.shadow} scale={0.62}>
          <planeGeometry />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.003} material={things.pool} scale={1.5}>
          <planeGeometry />
        </mesh>
      </group>
      <group ref={globe} position={v.from} scale={RADIUS / GLASS}>
        <Globe state="idle" engine={SILENT} calm={false} room={textures.around.image as HTMLImageElement} />
      </group>
    </>
  );
}
