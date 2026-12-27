import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { LAMPLIGHT, store } from "../InteriorScene/bookModel";
import { TABLET } from "./screen";

/** Headphones, their stand and a tablet, built here in metres. The lamp over the table is baked into the room, so its
    light is painted on their corners the way the bake would have: from above, and dim underneath. */

const LAMP = new THREE.Vector3(-0.25, 0.85, 0.45).normalize();

/** `under` darkens what is close to the table, up to that height. */
export function lit(g: THREE.BufferGeometry, strength = 1, under = 0) {
  const flat = g.index ? g.toNonIndexed() : g;
  const { position, normal } = flat.attributes;
  const n = new THREE.Vector3();
  const color = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(normal, i);
    const near = under ? THREE.MathUtils.lerp(0.35, 1, THREE.MathUtils.clamp(position.getY(i) / under, 0, 1)) : 1;
    const k = strength * near * (0.16 + 0.14 * (n.y + 1) + 0.95 * Math.max(0, n.dot(LAMP)));
    LAMPLIGHT.forEach((c, j) => (color[i * 3 + j] = store(c * k)));
  }
  flat.setAttribute("color", new THREE.BufferAttribute(color, 3));
  for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "uv", "color"].includes(name)) flat.deleteAttribute(name);
  return flat;
}
export const join = (list: THREE.BufferGeometry[]) => mergeGeometries(list);
const mirrored = (make: (side: 1 | -1) => THREE.BufferGeometry[]) => [...make(1), ...make(-1)];

const CUP = 0.088; // from the middle of the head to the middle of a cup
/** Half of a cup's outline, from the cushion out: radius, and distance along the axis. Smoothed, so no edge shows up close. */
const CUP_SIDE = new THREE.SplineCurve([[0.0385, -0.004], [0.0395, 0.003], [0.0385, 0.011], [0.034, 0.018], [0.026, 0.0215], [0.013, 0.0224], [0.0001, 0.0225]].map(([r, x]) => new THREE.Vector2(r, x))).getPoints(40).map((p): [number, number] => [Math.max(0.0001, p.x), p.y]);

/** An arch over the head, from cup to cup. */
class Arch extends THREE.Curve<THREE.Vector3> {
  constructor(private wide: number, private high: number, private from = 0) {
    super();
  }
  getPoint(t: number, to = new THREE.Vector3()) {
    const a = Math.PI * (this.from + t * (1 - 2 * this.from));
    // a little squarer than a circle, as a headband is
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return to.set(this.wide * Math.sign(c) * Math.abs(c) ** 0.86, 0.028 + this.high * s ** 0.9, 0);
  }
}

/** Over-ear headphones; x runs from cup to cup and y up to the band. */
export function headphones() {
  const strap = (arch: Arch, thick: number, wide: number) => new THREE.TubeGeometry(arch, 144, thick, 24).scale(1, 1, wide / thick);
  const turned = (profile: [number, number][], side: 1 | -1) =>
    new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)), 112).rotateZ((-side * Math.PI) / 2).scale(1, 1.16, 1).translate(side * CUP, 0, 0);
  const shell = [
    strap(new Arch(CUP + 0.012, 0.142), 0.0032, 0.0145),
    ...mirrored((side) => [turned(CUP_SIDE, side)]),
  ];
  const leather = [
    strap(new Arch(CUP + 0.004, 0.1345, 0.17), 0.0062, 0.0165),
    ...mirrored((side) => [new THREE.TorusGeometry(0.0275, 0.0118, 40, 112).rotateY(Math.PI / 2).scale(0.92, 1.18, 1).translate(side * (CUP - 0.012), 0, 0)]),
  ];
  const brass = mirrored((side) => [
    new THREE.TorusGeometry(0.0305, 0.0011, 12, 112).rotateY(Math.PI / 2).scale(1, 1.16, 1).translate(side * (CUP + 0.0198), 0, 0),
    // the arm the cup hangs from
    new THREE.CylinderGeometry(0.0024, 0.0024, 0.05, 24).translate(side * (CUP + 0.0125), 0.052, 0),
    new THREE.SphereGeometry(0.0042, 28, 20).translate(side * (CUP + 0.0125), 0.026, 0),
  ]);
  const dark = mirrored((side) => [new THREE.CircleGeometry(0.026, 80).rotateY((-side * Math.PI) / 2).scale(1, 1.18, 1).translate(side * (CUP - 0.006), 0, 0)]);
  return { shell: join(shell.map((g) => lit(g, 1.25))), leather: join(leather.map((g) => lit(g))), brass: join(brass.map((g) => lit(g, 1.1))), dark: join(dark.map((g) => lit(g, 0.5))) };
}

/** The post they hang on; its origin stands on the table. */
export function headphoneStand() {
  const base = new THREE.LatheGeometry([[0.0001, 0], [0.052, 0], [0.054, 0.003], [0.053, 0.0095], [0.05, 0.012], [0.0001, 0.012]].map(([r, y]) => new THREE.Vector2(r, y)), 56);
  const saddle = new THREE.CylinderGeometry(0.022, 0.022, 0.03, 32, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, 0.2055, 0);
  return { black: join([lit(base, 1, 0.012), lit(saddle)]), brass: lit(new THREE.CylinderGeometry(0.0055, 0.0055, 0.2, 20).translate(0, 0.106, 0), 1, 0.05) };
}

export const plate = (w: number, h: number, r: number) => {
  const s = new THREE.Shape();
  const [x, y] = [w / 2, h / 2];
  s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false).lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false).lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};

/** How round the lit screen's corners are, as a part of its height. */
export const CORNER = 0.03;

/** The tablet around its lit screen, whose middle is the origin and which looks along z. */
export function tablet(width: number, height: number) {
  const { bezel, thick } = TABLET;
  const edge = 0.0012;
  const round = CORNER * height;
  const body = new THREE.ExtrudeGeometry(plate(width + 2 * (bezel - edge), height + 2 * (bezel - edge), round + bezel - edge), { depth: thick - 2 * edge, bevelThickness: edge, bevelSize: edge, bevelSegments: 4, curveSegments: 12 }).translate(0, 0, -thick + edge - 0.0006);
  const glass = new THREE.ShapeGeometry(plate(width + 2 * bezel - 0.004, height + 2 * bezel - 0.004, round + bezel - 0.002), 12).translate(0, 0, -0.0003);
  const screen = new THREE.ShapeGeometry(plate(width, height, round), 12);
  const { position, uv } = screen.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  return { body: lit(body, 0.7), glass: lit(glass, 0.3), screen };
}

/** What holds the tablet: a round foot and a bent arm, from the table to the middle of its back.
    `back` is that point, from the foot. */
export function tabletStand(back: THREE.Vector3) {
  const foot = new THREE.LatheGeometry([[0.0001, 0], [0.066, 0], [0.068, 0.002], [0.067, 0.006], [0.064, 0.008], [0.0001, 0.008]].map(([r, y]) => new THREE.Vector2(r, y)), 64);
  const arm = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.006, 0), new THREE.Vector3(0, back.y * 0.45, 0), new THREE.Vector3(back.x * 0.12, back.y * 0.86, back.z * 0.12), back], false, "catmullrom", 0.4);
  return { shell: join([lit(foot, 1.2, 0.008), lit(new THREE.TubeGeometry(arm, 40, 0.0075, 16), 1.1, 0.08)]) };
}

/** The soft dark a thing leaves on the table under it. */
export function contactShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d");
  if (c) {
    const g = c.createRadialGradient(64, 64, 18, 64, 64, 64);
    g.addColorStop(0, "rgb(8 4 2 / 0.7)");
    g.addColorStop(0.5, "rgb(8 4 2 / 0.3)");
    g.addColorStop(1, "rgb(8 4 2 / 0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}

/** Leaves nothing where it is drawn, not even the canvas: what the page has behind it is seen there. */
export const clearGlass = () =>
  new THREE.ShaderMaterial({
    blending: THREE.NoBlending,
    vertexShader: "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "void main(){ gl_FragColor = vec4(0.); }",
  });
