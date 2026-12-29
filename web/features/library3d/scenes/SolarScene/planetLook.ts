import * as THREE from "three";

import { BODIES, RINGS } from "./planets";

/** How the Sun, the planets and their ways look. The Sun is the one light among them, so each has its own day and night. All of it is
    drawn after the hall has been dimmed (`veil`), so even what is solid counts as seen through. Places are as the eye sees them. */

export type Light = ReturnType<typeof sunlight>;
export const sunlight = () => ({
  /** the middle of the Sun, and of the whole model */
  uSun: { value: new THREE.Vector3() },
  uMiddle: { value: new THREE.Vector3() },
  uUp: { value: new THREE.Vector3(0, 1, 0) },
  uTime: { value: 0 },
});

const NOISE = /* glsl */ `
  float h31(vec3 p){ p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

type U<T> = { value: T };
const FOOT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const BALL = /* glsl */ `
  varying vec3 vEye, vN, vAt; varying vec2 vUv;
  void main(){ vec4 e = modelViewMatrix * vec4(position, 1.); vEye = e.xyz; vN = normalMatrix * normal; vAt = position; vUv = uv; gl_Position = projectionMatrix * e; }`;

export type Globe = {
  map: U<THREE.Texture | null>;
  /** its picture is here, 0..1; until then it is a ball of `tone` */
  ready: U<number>;
  tone: U<THREE.Vector3>;
  /** the light its air throws round its edge */
  air: U<THREE.Vector3>;
  /** how much of a lamp the reader holds to its night side */
  lamp: U<number>;
};
export type Ringed = { middle: U<THREE.Vector3>; size: U<number>; axis: U<THREE.Vector3>; strip: U<THREE.Texture | null> };

const SUNLIT = /* glsl */ `
  uniform vec3 uSun; uniform float uTime, lamp; const vec3 KEY = vec3(-.42, .67, .61);`;

export function globe(light: Light, g: Globe, more: { clouds?: U<THREE.Texture | null>; ringed?: Ringed } = {}) {
  const { clouds, ringed } = more;
  return new THREE.ShaderMaterial({
    uniforms: { ...light, ...g, ...(clouds && { clouds }), ...ringed } as unknown as Record<string, THREE.IUniform>,
    defines: { ...(clouds && { CLOUDS: 1 }), ...(ringed && { RINGED: 1 }) },
    transparent: true,
    vertexShader: BALL,
    fragmentShader: /* glsl */ `
      varying vec3 vEye, vN, vAt; varying vec2 vUv;
      uniform sampler2D map; uniform float ready; uniform vec3 tone, air;
      ${SUNLIT}
      #ifdef CLOUDS
        uniform sampler2D clouds;
      #endif
      #ifdef RINGED
        uniform sampler2D strip; uniform vec3 middle, axis; uniform float size;
      #endif
      void main(){
        vec3 n = normalize(vN), v = -normalize(vEye), l = normalize(uSun - vEye);
        vec3 own = mix(tone, texture2D(map, vUv).rgb, ready);
        float c = dot(n, l), gloss = 0.;
        #ifdef CLOUDS
          float cloud = texture2D(clouds, vUv + vec2(uTime * .0035, 0.)).r * ready;
          float sea = smoothstep(.02, .14, own.b - own.r);
          gloss = sea * (1. - cloud) * pow(max(0., dot(n, normalize(l + v))), 34.) * .55;
          own = mix(own * 1.25, vec3(.95), cloud * .82);
        #endif
        float day = clamp((c + .05) / 1.05, 0., 1.);
        #ifdef RINGED
          float t = dot(middle - vEye, axis) / dot(l, axis);
          float r = length(vEye + l * t - middle) / size;
          if (t > 0. && r > ${RINGS.from.toFixed(2)} && r < ${RINGS.to.toFixed(2)}) day *= 1. - .72 * texture2D(strip, vec2((r - ${RINGS.from.toFixed(2)}) / ${(RINGS.to - RINGS.from).toFixed(2)}, .5)).a * ready;
        #endif
        float rim = 1. - max(0., dot(n, v));
        vec3 sum = own * (vec3(1., .95, .87) * day * mix(1.5, 2.1, lamp) + vec3(.62, .74, 1.) * (.075 + lamp * (.06 + .38 * max(0., dot(n, KEY)))));
        sum += vec3(1., .95, .85) * gloss * step(0., c);
        sum += air * (pow(rim, 2.6) * smoothstep(-.35, .5, c) * 1.1);
        gl_FragColor = vec4(sum, 1.);
        ${FOOT}
      }`,
  });
}

/** Saturn's rings, lit from either side, with the planet's own shadow across them. */
export const rings = (light: Light, ringed: Ringed, lamp: U<number>, ready: U<number>) =>
  new THREE.ShaderMaterial({
    uniforms: { ...light, ...ringed, lamp, ready } as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: BALL,
    fragmentShader: /* glsl */ `
      varying vec3 vEye, vN, vAt; varying vec2 vUv;
      uniform sampler2D strip; uniform vec3 middle, axis; uniform float size, ready;
      ${SUNLIT}
      void main(){
        float r = (length(vAt.xy) - ${RINGS.from.toFixed(2)}) / ${(RINGS.to - RINGS.from).toFixed(2)};
        vec4 own = texture2D(strip, vec2(r, .5));
        vec3 l = normalize(uSun - vEye), to = middle - vEye;
        float along = dot(to, l), off = length(to - l * along);
        float dark = along > 0. ? smoothstep(size * 1.03, size * .95, off) : 0.;
        /* the lit side faces the reader when both are on one side of the rings */
        float same = step(0., dot(l, axis) * dot(-vEye, axis));
        float lit = mix(.42, 1., same) * (.55 + .45 * abs(dot(l, axis)));
        gl_FragColor = vec4(own.rgb * vec3(1., .86, .66) * (lit * 2.9 * (1. - dark) + .09), own.a * .96 * ready);
        ${FOOT}
      }`,
  });

export const sun = (light: Light, map: U<THREE.Texture | null>, ready: U<number>) =>
  new THREE.ShaderMaterial({
    uniforms: { ...light, map, ready } as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    vertexShader: BALL,
    fragmentShader: /* glsl */ `
      varying vec3 vEye, vN, vAt; varying vec2 vUv;
      uniform sampler2D map; uniform float ready, uTime;
      ${NOISE}
      void main(){
        float f = max(0., -dot(normalize(vEye), normalize(vN)));
        vec3 p = vAt; /* its surface boils */
        float boil = noise(p * 7. + uTime * .16) * .5 + noise(p * 17. - uTime * .22) * .3 + noise(p * 41. + uTime * .3) * .2;
        float grain = mix(.55, texture2D(map, vUv).r, ready) * .55 + boil * .75;
        float hot = clamp(grain * 1.25 - .2 + f * .28, 0., 1.);
        vec3 c = mix(vec3(.8, .08, .0), mix(vec3(.9, .13, .002), vec3(1., .43, .045), hot), smoothstep(0., .55, f));
        c *= .42 + .8 * hot;
        c += vec3(1., .22, .01) * pow(1. - f, 3.) * .5;
        gl_FragColor = vec4(c, 1.);
        ${FOOT}
      }`,
  });

/** Its light in the air: `size` metres to where it ends. */
export const corona = (light: Light, much: U<number>) =>
  new THREE.ShaderMaterial({
    uniforms: { ...light, much } as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; vec4 e = modelViewMatrix * vec4(0., 0., 0., 1.); e.xy += position.xy; gl_Position = projectionMatrix * e; }",
    fragmentShader: /* glsl */ `
      uniform float much, uTime; varying vec2 vUv;
      ${NOISE}
      void main(){
        float d = length(vUv), a = atan(vUv.y, vUv.x);
        vec2 way = vUv / max(d, .001);
        float rays = noise(vec3(way * 3.2, uTime * .12)) * .6 + noise(vec3(way * 9., uTime * .2 + 4.)) * .4;
        float glow = exp(-d * 9.) * .62 + exp(-d * 4.) * .3 * (.45 + 1.1 * rays);
        glow *= smoothstep(1., .55, d) * much;
        gl_FragColor = vec4(mix(vec3(1., .3, .05), vec3(1., .62, .22), exp(-d * 5.)) * glow, 1.);
        #include <colorspace_fragment>
      }`,
  });

/* ------------------------------------------------- their ways */

/** A line of `n` pieces with room for two edges. The one drawn sets its points; `along` runs from 0 to 1. */
export function thread(n: number) {
  const g = new THREE.BufferGeometry();
  const size = (n + 1) * 2;
  const side = new Float32Array(size);
  const along = new Float32Array(size);
  const index: number[] = [];
  for (let i = 0; i <= n; i++) {
    side[2 * i] = -1;
    side[2 * i + 1] = 1;
    along[2 * i] = along[2 * i + 1] = i / n;
    if (i < n) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
  }
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(size * 3), 3));
  g.setAttribute("ahead", new THREE.BufferAttribute(new Float32Array(size * 3), 3));
  g.setAttribute("side", new THREE.BufferAttribute(side, 1));
  g.setAttribute("along", new THREE.BufferAttribute(along, 1));
  g.setIndex(index);
  return g;
}

/** Lay a thread through the points `at` gives, one more than its pieces. */
export function lay(g: THREE.BufferGeometry, at: (part: number) => { x: number; y: number; z: number }) {
  const here = g.getAttribute("position") as THREE.BufferAttribute;
  const ahead = g.getAttribute("ahead") as THREE.BufferAttribute;
  const n = here.count / 2 - 1;
  let p = at(0);
  for (let i = 0; i <= n; i++) {
    const q = at((i + 1) / n); // one past the end keeps the last piece straight
    for (const k of [2 * i, 2 * i + 1]) {
      here.setXYZ(k, p.x, p.y, p.z);
      ahead.setXYZ(k, q.x, q.y, q.z);
    }
    p = q;
  }
  here.needsUpdate = ahead.needsUpdate = true;
}

export const circle = () => {
  const g = thread(160);
  lay(g, (part) => ({ x: Math.cos(part * 2 * Math.PI), y: 0, z: -Math.sin(part * 2 * Math.PI) }));
  return g;
};

/** `tail` makes it fade towards its end, as light left behind. */
export const line = (light: Light, tone: THREE.Vector3, much: U<number>, wide: number, tail: boolean) =>
  new THREE.ShaderMaterial({
    uniforms: { ...light, tone: { value: tone }, much, wide: { value: wide } } as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 ahead; attribute float side, along; uniform float wide; varying float vSide, vAlong; varying vec3 vEye;
      void main(){
        vec3 e = (modelViewMatrix * vec4(position, 1.)).xyz, f = (modelViewMatrix * vec4(ahead, 1.)).xyz;
        vec3 way = f - e, across = cross(way, e);
        e += (dot(across, across) > 0. ? normalize(across) : vec3(0.)) * side * wide * clamp(-e.z / 1.6, .1, 4.) * ${tail ? "mix(1., .35, along)" : "1."};
        vSide = side; vAlong = along; vEye = e; gl_Position = projectionMatrix * vec4(e, 1.); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tone; uniform float much; varying float vSide, vAlong; varying vec3 vEye;
      void main(){
        float a = smoothstep(1., .25, abs(vSide)) * much ${tail ? "* pow(1. - vAlong, 1.35)" : ""};
        gl_FragColor = vec4(tone * a, a * .8);
        #include <colorspace_fragment>
      }`,
  });

/** Points of light. `all` is 1 for those that are looked at, and 0 for a sky, which is only seen beyond the planets. */
function dots(light: Light, much: U<number>, pixels: U<number>, all: 0 | 1, at: number[], big: number[]) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute("big", new THREE.Float32BufferAttribute(big, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { ...light, much, pixels, all: { value: all } } as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float big; uniform float pixels, uTime, all; uniform vec3 uMiddle; varying float vMuch;
      void main(){ vec4 e = modelViewMatrix * vec4(position, 1.);
        vMuch = mix(smoothstep(.1, .5, uMiddle.z - e.z), 1., all) * big * (.8 + .2 * sin(uTime * (1. + big * 2.) + position.x * 900.));
        gl_PointSize = pixels * mix(1.1 + 2.3 * big, 2.2 + 4.2 * big, all); gl_Position = projectionMatrix * e; }`,
    fragmentShader: /* glsl */ `
      uniform float much; varying float vMuch;
      void main(){ float d = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(vec3(.82, .88, 1.) * exp(-d * d * 3.) * vMuch * much, 1.);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Points(geometry, material);
}

/** The fixed stars round all of it. */
export function sky(light: Light, much: U<number>, pixels: U<number>) {
  const [n, at, big] = [420, [] as number[], [] as number[]];
  let seed = 11;
  const any = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (big.length < n) {
    const [up, a, far] = [any() * 0.92, any() * 2 * Math.PI, 0.2 + 0.06 * any()];
    const flat = Math.sqrt(1 - up * up);
    at.push(far * flat * Math.cos(a), far * up - 0.03, far * flat * Math.sin(a));
    big.push(0.35 + 0.65 * any() ** 5);
  }
  return dots(light, much, pixels, 0, at, big);
}
/** And the far ones behind a near star. */
export const wall = (light: Light, much: U<number>, pixels: U<number>, stars: { x: number; y: number; z: number; big: number }[]) =>
  dots(light, much, pixels, 1, stars.flatMap((s) => [s.x, s.y, s.z]), stars.map((s) => s.big));

/** A name, in the book's own typeface. */
export function label(text: string) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [320, 72];
  const c = canvas.getContext("2d")!;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.shadowColor = "rgba(0,0,0,.9)";
  c.shadowBlur = 10;
  c.fillStyle = "#efe6d2";
  const map = new THREE.CanvasTexture(canvas);
  const write = (family: string) => {
    c.clearRect(0, 0, 320, 72);
    c.font = `600 44px ${family}`;
    c.fillText(text, 160, 38);
    map.needsUpdate = true;
  };
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 30;
  sprite.scale.set(0.0445, 0.01, 1);
  return { sprite, write, dispose: () => (map.dispose(), material.dispose()) };
}

/** The hall steps back: a dark over everything drawn before, less in the middle. */
export const veil = (much: U<number>) =>
  new THREE.ShaderMaterial({
    uniforms: { much },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: "varying vec2 vAt; void main(){ vAt = position.xy * 2.; gl_Position = vec4(position.xy * 2., 0., 1.); }",
    fragmentShader: "uniform float much; varying vec2 vAt; void main(){ gl_FragColor = vec4(.004, .004, .006, much * mix(.94, 1.06, smoothstep(.2, 1.3, length(vAt)))); }",
  });

/** A mist of night round the planets, so that they shine in a bright hall too. It fades as the hall itself goes dark. */
export const night = (much: U<number>) =>
  new THREE.ShaderMaterial({
    uniforms: { much },
    transparent: true,
    depthWrite: false,
    vertexShader: "varying vec2 vAt; void main(){ vAt = position.xy * 2.; vec4 e = modelViewMatrix * vec4(0., 0., 0., 1.); e.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * e; }",
    fragmentShader: `uniform float much; varying vec2 vAt; ${NOISE}
      void main(){ float d = length(vAt); if (d > 1.) discard;
        /* a mist, thickest behind the planets and gone long before its edge: the user found a black ball too dark */
        float a = pow(1. - smoothstep(0., 1., d), 1.15) * .74;
        vec3 c = mix(vec3(.022, .026, .1), vec3(.13, .1, .36), smoothstep(.0, .85, d));
        vec2 g = vAt * 46.; vec2 cell = floor(g); float is = step(.95, h31(vec3(cell, 3.)));
        float s = is * smoothstep(.2, .02, length(fract(g) - .5)) * (.35 + .65 * h31(vec3(cell, 8.))) * smoothstep(.8, .3, d);
        gl_FragColor = vec4(c + s * .8, clamp(a + s * .5, 0., 1.) * much);
        #include <colorspace_fragment>
      }`,
  });

/* ------------------------------------------------- the table */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** What is engraved in the glass: the Earth stands over the month it is. `at` gives the angle of a month's first day. */
export function engraving(at: (month: number) => number) {
  const size = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  c.translate(size / 2, size / 2);
  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 16;
  const write = (family: string) => {
  c.clearRect(-size / 2, -size / 2, size, size);
  c.strokeStyle = c.fillStyle = "#e9e2d2";
  const ring = (r: number, wide: number, a = 1) => {
    c.globalAlpha = a;
    c.lineWidth = wide;
    c.beginPath();
    c.arc(0, 0, r * (size / 2), 0, 2 * Math.PI);
    c.stroke();
  };
  ring(0.955, 3, 0.9);
  ring(0.835, 2, 0.55);
  for (const r of [0.2, 0.36, 0.52, 0.68]) ring(r, 1.5, 0.16);
  for (let i = 0; i < 360; i += 2) {
    const a = (i * Math.PI) / 180;
    const [from, to] = [0.955, i % 10 ? 0.942 : 0.925].map((r) => (r * size) / 2);
    c.globalAlpha = i % 10 ? 0.35 : 0.7;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(Math.cos(a) * from, Math.sin(a) * from);
    c.lineTo(Math.cos(a) * to, Math.sin(a) * to);
    c.stroke();
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `500 46px ${family}`;
  c.letterSpacing = "5px";
  MONTHS.forEach((month, i) => {
    const a = at(i);
    c.globalAlpha = 0.6;
    c.beginPath();
    c.moveTo(Math.cos(a) * 0.835 * (size / 2), -Math.sin(a) * 0.835 * (size / 2));
    c.lineTo(Math.cos(a) * 0.925 * (size / 2), -Math.sin(a) * 0.925 * (size / 2));
    c.stroke();
    const middle = a + Math.atan2(Math.sin(at((i + 1) % 12) - a), Math.cos(at((i + 1) % 12) - a)) / 2;
    c.save();
    c.rotate(-middle + Math.PI / 2);
    c.globalAlpha = 0.85;
    c.fillText(month.toUpperCase(), 0, -0.879 * (size / 2));
    c.restore();
  });
  map.needsUpdate = true;
  };
  return { map, write };
}

export type Mirrored = { balls: U<THREE.Vector4[]>; tones: U<THREE.Vector3[]>; lit: U<number> };
/** Black glass: it mirrors every planet and its light, and the engraving glows a little where the Sun stands over it. */
export const glass = (light: Light, map: THREE.Texture, { balls, tones, lit }: Mirrored) =>
  new THREE.ShaderMaterial({
    uniforms: { ...light, map: { value: map }, balls, tones, lit } as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    vertexShader: BALL,
    fragmentShader: /* glsl */ `
      varying vec3 vEye, vN, vAt; varying vec2 vUv;
      uniform sampler2D map; uniform vec3 uSun, uUp; uniform float lit; uniform vec4 balls[${BODIES.length}]; uniform vec3 tones[${BODIES.length}];
      void main(){
        vec3 v = normalize(vEye), r = reflect(v, uUp);
        float f = .05 + .95 * pow(1. - max(0., -dot(v, uUp)), 5.);
        vec3 to = uSun - vEye; float near = 1. / (1. + dot(to, to) * 9.);
        float cut = texture2D(map, vUv).a;
        vec3 c = vec3(.011, .011, .012) + vec3(.09, .1, .11) * f * (1. - lit);
        c += vec3(1., .78, .5) * near * near * .035;
        c += mix(vec3(.42, .4, .36), vec3(1., .72, .4) * 1.7, near) * cut * mix(.55, .5 + .7 * near, lit);
        for (int i = 0; i < ${BODIES.length}; i++) {
          vec3 b = balls[i].xyz - vEye; float t = dot(b, r), d = length(b - r * t) / max(balls[i].w, 1e-4);
          if (t <= 0.) continue;
          c += tones[i] * (smoothstep(1.15, .75, d) + (i == 0 ? .55 * exp(-d * .55) : .1 * exp(-d))) * (f * 1.5 + .16);
        }
        gl_FragColor = vec4(c, 1.);
        ${FOOT}
      }`,
  });
