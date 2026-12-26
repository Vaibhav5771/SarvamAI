"use client";

import { useTexture } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { EYE } from "../../CameraController/framing";
import data from "../../data/exterior.json";
import { CUT_URLS, CUTS, type ExteriorTextures } from "./assets";

const [GX0, GX1, GY0, GY1] = data.ground;

/** Repeatable random numbers, so the lawn is the same on every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Points on the lawn, thinning with distance the way the eye does; the path stays clear. */
function scatter(count: number, near: number, far: number, seed: number) {
  const r = seeded(seed);
  const out: { x: number; z: number; r: number }[] = [];
  while (out.length < count) {
    const d = near * (far / near) ** r();
    const a = (r() - 0.5) * 2.1;
    const x = EYE.x + Math.sin(a) * d;
    const z = EYE.z - Math.cos(a) * d;
    if (Math.abs(x) < 2.68 || z < 9.5 || Math.abs(x) > 44) continue;
    out.push({ x, z, r: r() });
  }
  return out;
}

/** Grass blades that take their light from the lawn's baked map, so tree shadows fall across them. */
function Grass({ count, light }: { count: number; light: THREE.Texture }) {
  const ref = useRef<THREE.InstancedMesh>(null);

  const tuft = useMemo(() => {
    const r = seeded(3);
    const pos: number[] = [];
    const tip: number[] = [];
    for (let i = 0; i < 13; i++) {
      const a = r() * 6.283;
      const at = [(r() - 0.5) * 0.34, (r() - 0.5) * 0.34];
      const h = 0.07 + r() * 0.13;
      const w = 0.0045 + r() * 0.004;
      const bend = 0.02 + r() * 0.07;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const p = (side: number, up: number, out: number) => [at[0] + c * side - s * out, up, at[1] + s * side + c * out];
      const q = [p(-w, 0, 0), p(w, 0, 0), p(-w * 0.8, h * 0.55, bend * 0.35), p(w * 0.8, h * 0.55, bend * 0.35), p(0, h, bend)];
      for (const [k, t] of [[0, 0], [1, 0], [3, 0.55], [0, 0], [3, 0.55], [2, 0.55], [2, 0.55], [3, 0.55], [4, 1]] as const) {
        pos.push(...q[k]);
        tip.push(t);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("tip", new THREE.Float32BufferAttribute(tip, 1));
    return g;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { light: { value: light }, area: { value: new THREE.Vector4(GX0, GX1 - GX0, GY0, GY1 - GY0) } },
        vertexShader: /* glsl */ `
          attribute float tip; uniform sampler2D light; uniform vec4 area; varying vec3 vC;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
          void main(){
            vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
            vec3 base = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
            vec3 l = texture2D(light, vec2((base.x - area.x) / area.y, 1. - (-base.z - area.z) / area.w)).rgb * ${data.lightMax.toFixed(1)};
            float r = h(base.xz), patchy = .5 + .5 * sin(base.x * .7 + sin(base.z * .5) * 2.);
            vec3 green = mix(vec3(.085, .135, .032), vec3(.19, .185, .058), r * .6 + patchy * .4);
            vC = green * mix(.28, 1.75, tip) * l;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vC;
          void main(){ gl_FragColor = vec4(vC, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [light],
  );

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    scatter(count, 3.2, 34, 21).forEach((p, i) => {
      // Far tufts grow a little, so fewer of them still close the lawn.
      const s = (0.75 + p.r * 0.7) * (1 + Math.max(0, EYE.z - p.z - 8) * 0.035);
      m.compose(new THREE.Vector3(p.x, 0, p.z), q.setFromAxisAngle(up, p.r * 40), new THREE.Vector3(s, 0.8 + p.r * 0.75, s));
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [count]);

  return <instancedMesh ref={ref} args={[tuft, material, count]} frustumCulled={false} />;
}

/** Small white flowers in the lawn. */
function Flowers({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    scatter(count, 4.5, 30, 77).forEach((p, i) => {
      o.position.set(p.x, 0.14 + p.r * 0.1, p.z);
      o.rotation.set(-1.0 - p.r * 0.5, 0, p.r * 9);
      o.scale.setScalar(0.7 + p.r * 0.6);
      o.updateMatrix();
      ref.current?.setMatrixAt(i, o.matrix);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [count]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <circleGeometry args={[0.02, 7]} />
      <meshBasicMaterial color="#cfc4b4" side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

function prepareCuts(ts: THREE.Texture[]) {
  for (const t of ts) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
}

/** Trees, shrubs and the far tree line: cut-outs rendered from the reader's eye in the same light. */
function Cutouts() {
  const maps = useTexture(CUT_URLS, prepareCuts);
  return CUTS.map((c, i) => (
    <mesh key={c.name} position={[c.p[0], c.p[2], -c.p[1]]} rotation-y={-c.yaw} renderOrder={c.name === "far" ? 0 : 3}>
      <planeGeometry args={[c.w, c.h]} />
      <meshBasicMaterial map={maps[i]} color={[data.cutMax, data.cutMax, data.cutMax]} transparent premultipliedAlpha alphaTest={0.04} />
    </mesh>
  ));
}

export function Landscape({ detail, textures }: { detail: "high" | "low"; textures: ExteriorTextures }) {
  return (
    <>
      {/* The world past the baked lawn, fading into evening haze */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.06, -60]}>
        <planeGeometry args={[600, 260]} />
        <meshBasicMaterial color="#3b3a22" />
      </mesh>
      <Cutouts />
      <Grass count={detail === "high" ? 9000 : 3500} light={textures.lightLawn} />
      <Flowers count={detail === "high" ? 520 : 200} />
    </>
  );
}
