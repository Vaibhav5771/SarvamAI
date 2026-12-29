"use client";

import { Html } from "@react-three/drei";
import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { SOLAR } from "../../data/cabinets";
import hall from "../../data/interior.json" with { type: "json" };
import { contactShadow } from "../AudiobookScene/models";
import type { InteriorTextures } from "../InteriorScene/assets";
import { guideLooks } from "../InteriorScene/looks";
import { solarEye } from "./eye";
import type { Body } from "./planets";
import type { Solar } from "./solar";
import { SolarStage } from "./SolarStage";
import { table, TOP } from "./table";

const DRAG = 6; // pixels: less is a touch
const COME_S = 1.5; // seconds from standing before it to being in it
const LEAVE_S = 0.8;
const FROM = 7; // metres: from farther off it stands still, so the hall needn't be drawn for it

type Props = {
  textures: InteriorTextures;
  solar: Solar;
  /** the reader has arrived and is at it; `chosen` already on the way */
  here: boolean;
  chosen: boolean;
  highlighted: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string, door: number) => void;
};

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The showpiece of the hall, on the first table of the right-hand wall. Table and planets are made in the page: no bake. */
export function SolarTable({ textures, solar, here, chosen, highlighted, onHover, onSelect }: Props) {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const looks = useMemo(() => guideLooks(textures), [textures]);
  const things = useMemo(() => ({ model: table(), shadow: contactShadow() }), []);
  const stage = useMemo(() => new SolarStage(things.model.glass, invalidate), [things, invalidate]);
  useEffect(() => {
    const stop = stage.setType(getComputedStyle(document.documentElement).getPropertyValue("--font-literata").trim() || "serif");
    return () => {
      stop();
      stage.dispose();
    };
  }, [stage]);
  const k = useRef(0);
  const { x, z, radius } = hall.solar;

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const tell = () => solar.calm(calm.matches);
    if (calm.matches) tell();
    calm.addEventListener("change", tell);
    const stop = solar.subscribe(invalidate);
    return () => {
      calm.removeEventListener("change", tell);
      stop();
    };
  }, [solar, invalidate]);
  useEffect(() => invalidate(), [here, highlighted, invalidate]);

  useFrame(({ camera, size }, passed) => {
    const dt = Math.min(passed, 0.1);
    k.current = still() ? (here ? 1 : 0) : THREE.MathUtils.clamp(k.current + (here ? dt / COME_S : -dt / LEAVE_S), 0, 1);
    const away = Math.hypot(camera.position.x - x, camera.position.z - z);
    if (here || away < FROM) solar.tick(dt);
    stage.draw(solar, dt, k.current, size);
    if (still() ? solar.moving && solar.close < 1 : here || k.current > 0) invalidate();
  });

  // At the table the pointer is theirs: a touch flies to a planet, pulling one takes time along, and anything else turns the whole.
  useEffect(() => {
    if (!here) return;
    const { gl, camera } = get();
    const el = gl.domElement;
    const down = new Map<number, { x: number; y: number }>();
    let far = 0;
    let leading: Body | null = null;
    let under: Body | null = null;
    let apart = 0;
    const ray = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      const caster = new THREE.Raycaster();
      caster.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
      return caster.ray;
    };
    const span = () => {
      const [a, b] = [...down.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const press = (e: PointerEvent) => {
      if (e.button !== 0) return;
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (down.size === 2) {
        apart = span();
        leading = null;
        solar.drop();
        return;
      }
      far = 0;
      under = stage.pick(ray(e));
      leading = under && stage.leads(under, solar) ? under : null;
    };
    const move = (e: PointerEvent) => {
      const last = down.get(e.pointerId);
      if (!last) {
        if (e.pointerType === "mouse") {
          const on = stage.pick(ray(e));
          el.style.cursor = on ? (stage.leads(on, solar) ? "grab" : "pointer") : "";
        }
        return;
      }
      const [dx, dy] = [e.clientX - last.x, e.clientY - last.y];
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      far += Math.abs(dx) + Math.abs(dy);
      if (down.size === 2) {
        const now = span();
        if (now > 0 && apart > 0) stage.zoom(apart / now);
        apart = now;
      } else if (far > DRAG) {
        const at = leading && stage.over(ray(e));
        if (leading && at) {
          el.style.cursor = "grabbing";
          solar.lead(leading, at.x, at.z);
        } else if (!leading) stage.turn(dx * 0.0062, dy * 0.0042);
      }
      invalidate();
    };
    const up = (e: PointerEvent) => {
      if (!down.delete(e.pointerId)) return;
      if (far <= DRAG && e.type === "pointerup" && under && solar.look !== "transit" && !(solar.look === "near" && solar.body === under)) solar.near(under);
      leading = under = null;
      far = DRAG + 1; // the second finger of a pinch is no touch
      el.style.cursor = "";
      solar.drop();
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      stage.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022));
      invalidate();
    };
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof Element && e.target.closest("input, textarea, select, [data-own-keys]"))) return;
      const by = { ArrowLeft: [0.16, 0], ArrowRight: [-0.16, 0], ArrowUp: [0, 0.09], ArrowDown: [0, -0.09] }[e.key];
      if (by) stage.turn(by[0], by[1]);
      else if (e.key === "+" || e.key === "=") stage.zoom(0.88);
      else if (e.key === "-") stage.zoom(1.14);
      else return;
      e.preventDefault();
      invalidate();
    };
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    addEventListener("keydown", key, true);
    return () => {
      solar.drop();
      el.style.cursor = "";
      el.removeEventListener("pointerdown", press);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      removeEventListener("keydown", key, true);
    };
  }, [here, get, solar, stage, invalidate]);

  // Whoever leaves finds the whole of it again.
  useEffect(() => {
    if (chosen) return;
    solarEye.aside.x = solarEye.aside.y = 0;
    solar.back();
  }, [chosen, solar]);

  return (
    <group position={[x, hall.room.floor, z]}>
      <mesh geometry={things.model.black} material={looks.black} />
      <mesh geometry={things.model.metal} material={looks.metal} />
      <mesh geometry={things.model.light}>
        <meshBasicMaterial color={[1.5, 1.45, 1.35]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} material={things.shadow} scale={1.15}>
        <planeGeometry />
      </mesh>
      <primitive object={stage.group} />
      {highlighted && !chosen && (
        <Html position={[0, TOP + 0.75, 0]} zIndexRange={[10, 0]} pointerEvents="none">
          <div className="dark pointer-events-none absolute bottom-0 w-max -translate-x-1/2 animate-in rounded-lg bg-background/85 px-3.5 py-2 text-center text-foreground shadow-lg duration-150 select-none fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none">
            <p className="font-serif text-[0.95rem] leading-snug">The Solar System</p>
            <p className="text-xs text-muted-foreground">Hold the planets in your hands</p>
          </div>
        </Html>
      )}
      {/* From across the hall, table and planets answer to the pointer as one. Unseen, but still hit. */}
      {!chosen && (
        <mesh
          visible={false}
          position-y={(TOP + 0.65) / 2}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation();
            if (e.pointerType === "mouse" && e.buttons === 0) onHover(SOLAR);
          }}
          onPointerOut={() => onHover(null)}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            if (e.delta <= DRAG) onSelect(SOLAR, 0);
          }}
        >
          <cylinderGeometry args={[radius + 0.1, radius, TOP + 0.65, 24]} />
        </mesh>
      )}
    </group>
  );
}
