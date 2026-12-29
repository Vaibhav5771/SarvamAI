import * as THREE from "three";

import { shortWay } from "../../CameraController/hall";
import { solarEye } from "./eye";
import * as look from "./planetLook";
import { BODIES, type Body, clamp, FAR_STARS, lerp, longitude, MOONS, on, ORBIT, placeOf, PLANETS, REACH, RINGS, shiftOf, SIZE, smooth, STAR, starAt, toward } from "./planets";
import type { Look, Solar } from "./solar";
import { monthAt, TOP } from "./table";

const SCALE = 4.5; // metres for each of the model's own
const HIGH = 0.37; // metres over the table
const FINGER = 0.017; // radians: the least there is to touch
const FIRST = 40; // drawn after everything of the hall, and after the veil over it
const STAR_GROWS = 1.19;
const { degToRad } = THREE.MathUtils;

const tone = (r: number, g: number, b: number) => new THREE.Vector3(r, g, b);
/** Colour, air, how far each leans, how fast it is seen to turn, and how many days of its way stay behind it as light. */
const LOOKS: Record<Exclude<Body, "sun">, { tone: THREE.Vector3; air: THREE.Vector3; lean: number; spin: number; trail: number }> = {
  mercury: { tone: tone(0.42, 0.38, 0.34), air: tone(0, 0, 0), lean: 0, spin: 0.05, trail: 62 },
  venus: { tone: tone(0.8, 0.62, 0.36), air: tone(0.5, 0.4, 0.2), lean: 3, spin: -0.05, trail: 160 },
  earth: { tone: tone(0.12, 0.24, 0.46), air: tone(0.22, 0.48, 1), lean: 23.4, spin: 0.12, trail: 250 },
  moon: { tone: tone(0.4, 0.4, 0.4), air: tone(0, 0, 0), lean: 0, spin: 0.03, trail: 0 },
  mars: { tone: tone(0.55, 0.2, 0.08), air: tone(0.32, 0.13, 0.06), lean: 25.2, spin: 0.12, trail: 480 },
  jupiter: { tone: tone(0.62, 0.48, 0.34), air: tone(0.16, 0.12, 0.08), lean: 3.1, spin: 0.2, trail: 1900 },
  saturn: { tone: tone(0.72, 0.58, 0.36), air: tone(0.16, 0.13, 0.08), lean: 26.7, spin: 0.18, trail: 2900 },
  uranus: { tone: tone(0.42, 0.66, 0.7), air: tone(0.16, 0.34, 0.38), lean: 97.8, spin: -0.14, trail: 4200 },
  neptune: { tone: tone(0.12, 0.24, 0.66), air: tone(0.1, 0.24, 0.62), lean: 28.3, spin: 0.15, trail: 5200 },
};
const LINE: Record<(typeof PLANETS)[number], THREE.Vector3> = { mercury: tone(0.42, 0.4, 0.4), venus: tone(0.95, 0.78, 0.42), earth: tone(0.07, 0.32, 1), mars: tone(1, 0.12, 0.03), jupiter: tone(1, 0.4, 0.12), saturn: tone(0.85, 0.58, 0.2), uranus: tone(0.25, 0.75, 0.8), neptune: tone(0.1, 0.25, 1) };
const PALE = tone(0.4, 0.34, 0.25);
const name = (b: Body) => b[0].toUpperCase() + b.slice(1);

/** How many times its own size away each is looked at from: room for rings and moons. */
const AWAY: Record<Body, number> = { sun: 5.4, mercury: 5.6, venus: 5.6, earth: 5.8, moon: 6, mars: 5.6, jupiter: 10.5, saturn: 9.5, uranus: 5.8, neptune: 5.8 };
/** Where the Sun stands to a planet looked at closely: this far round to the left of the eyes, so that both its day and its night are seen. */
const SUNWARD = 1.05;
/** In these years the slow outer planets then stand at the back and to the right, clear of Smriti's words. */
const TURNED = -0.55;

type Sight = { /** in the model */ at: THREE.Vector3; yaw: number; pitch: number; /** metres */ away: number; fov: number; grow: number };
type One = { body: Body; ball: THREE.Mesh; lamp: { value: number }; label: ReturnType<typeof look.label>; at: THREE.Vector3; /** how much of it is there, and how large it is just now */ here: number; size: number; way: { value: number }; trail: { value: number } };

/** The solar system over its table, and where a reader's eyes are while they are at it. It only draws what solar.ts says. */
export class SolarStage {
  readonly group = new THREE.Group();
  /** the engraved glass turns with the model */
  readonly plate = new THREE.Group();
  /** what the reader's hand adds to a look: turned, tipped, and nearer or farther */
  private hand = { yaw: 0, pitch: 0, zoom: 1 };
  private light = look.sunlight();
  private all = new THREE.Group();
  private ones: One[] = [];
  private much = { sky: { value: 0 }, corona: { value: 0 }, pixels: { value: 1 }, moons: { value: 0 }, star: { value: 0 }, veil: { value: 0 }, night: { value: 0 } };
  private trails: { geometry: THREE.BufferGeometry; body: Body; days: number }[] = [];
  private ringed: look.Ringed = { middle: { value: new THREE.Vector3() }, size: { value: 1 }, axis: { value: new THREE.Vector3(0, 1, 0) }, strip: { value: null } };
  private mirrored: look.Mirrored = { balls: { value: BODIES.map(() => new THREE.Vector4()) }, tones: { value: BODIES.map((b) => (b === "sun" ? tone(1.5, 0.85, 0.3) : LOOKS[b].tone)) }, lit: { value: 0 } };
  private moons: THREE.Mesh[] = [];
  private near!: { star: THREE.Group; mark: THREE.Mesh; beams: { geometry: THREE.BufferGeometry; much: { value: number } }[] };
  private spin = 0;
  private now: Sight = { at: new THREE.Vector3(), yaw: TURNED, pitch: 0.34, away: 1.6, fov: 42, grow: 1 };
  private from: Sight = { ...this.now, at: new THREE.Vector3() };
  private looked = "";
  private things: { dispose: () => void }[] = [];
  private v = new THREE.Vector3();
  private engraved: ReturnType<typeof look.engraving>;
  private gone = false;

  /** `onReady` whenever a picture has come. */
  constructor(glass: THREE.BufferGeometry, private onReady: () => void) {
    const { light, all, much, ringed } = this;
    const loader = new THREE.TextureLoader();
    const picture = (file: string, ready?: { value: number }) => {
      const map: { value: THREE.Texture | null } = { value: null };
      loader.load(`/library/planets/${file}.webp`, (t) => {
        if (this.gone) return t.dispose();
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = 8;
        map.value = t;
        this.things.push(t);
        if (ready) ready.value = 1;
        this.onReady();
      });
      return map;
    };
    const add = (to: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, order: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.renderOrder = FIRST + order;
      mesh.frustumCulled = false;
      to.add(mesh);
      this.things.push(geometry, material);
      return mesh;
    };

    // First the dark over the hall. By then the camera stands where it will, so here it is also seen where everything is.
    add(this.group, new THREE.PlaneGeometry(1, 1), look.veil(much.veil), 0).onBeforeRender = (_r, _s, camera) => this.aim(camera);
    this.engraved = look.engraving(monthAt);
    this.things.push(this.engraved.map);
    add(this.plate, glass, look.glass(light, this.engraved.map, this.mirrored), 1);

    add(all, new THREE.PlaneGeometry(1, 1), look.night(much.night), 0.5).scale.setScalar(0.56);

    ringed.strip = picture("rings");
    const ball = new THREE.SphereGeometry(1, 96, 56);
    for (const body of BODIES) {
      const ready = { value: 0 };
      const lamp = { value: 1 };
      const picked = picture(body, ready);
      let mesh: THREE.Mesh;
      if (body === "sun") mesh = add(all, ball, look.sun(light, picked, ready), 2);
      else {
        const { tone: t, air, lean } = LOOKS[body];
        const more = body === "earth" ? { clouds: picture("clouds") } : body === "saturn" ? { ringed } : {};
        mesh = add(all, ball, look.globe(light, { map: picked, ready, tone: { value: t }, air: { value: air }, lamp }, more), 2);
        mesh.rotation.set(0, 0, degToRad(-lean), "ZYX");
        if (body === "saturn") add(mesh, new THREE.RingGeometry(RINGS.from, RINGS.to, 160, 1), look.rings(light, ringed, lamp, ready), 6).rotation.x = -Math.PI / 2;
      }
      const sign = look.label(name(body));
      sign.sprite.renderOrder = FIRST + 10;
      all.add(sign.sprite);
      this.things.push(sign);
      this.ones.push({ body, ball: mesh, lamp, label: sign, at: new THREE.Vector3(), here: 1, size: SIZE[body], way: { value: 0 }, trail: { value: 0 } });
    }
    add(this.ones[0].ball, new THREE.PlaneGeometry(0.85, 0.85), look.corona(light, much.corona), 5);
    for (const { tone: [r, g, b] } of MOONS) this.moons.push(add(all, ball, look.globe(light, { map: { value: null }, ready: { value: 0 }, tone: { value: tone(r, g, b) }, air: { value: tone(0, 0, 0) }, lamp: { value: 1 } }), 2));

    // The circles themselves are thin and pale; what glows is where each has just been.
    const ring = look.circle();
    for (const body of PLANETS) {
      const { way, trail } = this.ones[BODIES.indexOf(body)];
      add(all, ring, look.line(light, LINE[body].clone().lerp(PALE, 0.5), way, 0.00085, false), 3).scale.setScalar(ORBIT[body]);
      const geometry = look.thread(260);
      add(all, geometry, look.line(light, LINE[body], trail, 0.0024, true), 4);
      this.trails.push({ geometry, body, days: LOOKS[body].trail });
    }
    const sky = look.sky(light, much.sky, much.pixels);
    const right = on(1, STAR.way - Math.PI / 2);
    const middle = on(STAR.wall, STAR.way);
    const wall = look.wall(light, much.star, much.pixels, FAR_STARS.map(([x, y, big]) => ({ x: middle.x + right.x * x, y, z: middle.z + right.z * x, big })));
    for (const points of [sky, wall]) {
      points.renderOrder = FIRST + 3;
      points.frustumCulled = false;
      this.things.push(points.geometry, points.material as THREE.Material);
      all.add(points);
    }

    const star = new THREE.Group();
    add(star, ball, look.sun(light, { value: null }, { value: 0 }), 2).scale.setScalar(0.0034);
    add(star, new THREE.PlaneGeometry(0.24, 0.24), look.corona(light, much.star), 5);
    const mark = add(all, new THREE.PlaneGeometry(0.13, 0.13), look.corona(light, much.star), 5);
    const beams = [tone(0.95, 0.75, 0.4), tone(0.5, 0.42, 0.3), tone(0.5, 0.42, 0.3)].map((colour, i) => {
      const amount = { value: 0 };
      const geometry = look.thread(1);
      add(all, geometry, look.line(light, colour, amount, i ? 0.0008 : 0.0016, false), 4);
      return { geometry, much: amount };
    });
    all.add(star);
    this.near = { star, mark, beams };
    all.position.y = TOP + HIGH;
    this.group.add(this.plate, all);
  }

  /** Names and months, in the library's own typeface; again once it is here. Returns how to stop waiting. */
  setType(family: string) {
    let off = false;
    this.gone = false;
    const write = () => {
      this.ones.forEach((o) => o.label.write(family));
      this.engraved.write(family);
      this.onReady();
    };
    write();
    const fonts = [`600 44px ${family}`, `500 46px ${family}`];
    if (!fonts.every((f) => document.fonts.check(f))) Promise.all(fonts.map((f) => document.fonts.load(f))).then(() => !off && write(), () => {});
    return () => {
      off = true;
    };
  }

  /** A turn of the hand: radians round, and up; and how much nearer. */
  turn(yaw: number, pitch: number) {
    this.hand.yaw += yaw;
    this.hand.pitch += pitch;
  }
  zoom(by: number) {
    this.hand.zoom = clamp(this.hand.zoom * by, 0.42, 1.7);
  }

  /** What the eyes are to see for a look, before the reader's hand changes it. `free` is what no panel covers, as parts of the picture. */
  private goal(kind: Look, body: Body, solar: Solar, aspect: number, free: { x: number; y: number }): Sight {
    const { day } = solar;
    const wide = (fov: number) => Math.tan(degToRad(fov / 2)) * Math.min(aspect * free.x, 2.4 * free.y); // half the width there is, a metre off
    if (kind === "near") {
      const p = placeOf(body, day);
      const toSun = Math.atan2(p.z, -p.x);
      const fov = 34;
      const away = Math.max(SIZE[body] * SCALE * AWAY[body], ((SIZE[body] * SCALE * AWAY[body]) / 5.6) * (1.3 / wide(fov)));
      return { at: new THREE.Vector3(p.x, p.y, p.z), yaw: body === "sun" ? this.from.yaw : Math.PI - SUNWARD - toSun, pitch: 0.2, away, fov, grow: 1 };
    }
    if (kind === "transit") return { at: new THREE.Vector3(), yaw: Math.PI - longitude("earth", day), pitch: 0, away: ORBIT.earth * SCALE, fov: aspect * free.x < 1 ? 62 : 40, grow: 1 };
    if (kind === "star") {
      const { x, z } = on(STAR.wall * 0.3, STAR.way);
      return { at: new THREE.Vector3(x, 0, z), yaw: Math.PI / 2 - STAR.way, pitch: 0.33, away: (STAR.wall * (aspect * free.x < 1 ? 0.8 : 1) * SCALE * STAR_GROWS) / wide(42), fov: 42, grow: STAR_GROWS };
    }
    return { at: new THREE.Vector3(), yaw: TURNED, pitch: 0.34, away: (REACH * SCALE * (aspect * free.x < 1 ? 1.03 : 1.14)) / wide(42), fov: 42, grow: 1 };
  }

  /** `k` is how much the reader is at the table, 0..1. */
  draw(solar: Solar, dt: number, k: number, size: { width: number; height: number }) {
    const { all, much, light, now, from, hand, v, moons, near: star } = this;
    const { day, look: kind, body: chosen } = solar;
    light.uTime.value += dt;

    const looked = `${kind} ${chosen}`;
    if (looked !== this.looked) {
      Object.assign(from, now, { at: now.at.clone() });
      Object.assign(hand, { yaw: 0, pitch: 0, zoom: 1 });
      this.looked = looked;
    }
    const free = { x: 1 - solarEye.aside.x / size.width, y: 1 - solarEye.aside.y / size.height };
    const goal = this.goal(kind, chosen, solar, size.width / size.height, free);
    const e = smooth(clamp(solar.close));
    const fixed = kind === "transit";
    hand.pitch = clamp(hand.pitch, -goal.pitch - (kind === "near" ? 1.1 : -0.06), 1.35 - goal.pitch);
    now.at.lerpVectors(from.at, goal.at, e);
    now.yaw = lerp(from.yaw, shortWay(from.yaw, goal.yaw), e) + (fixed ? 0 : hand.yaw * e);
    now.pitch = lerp(from.pitch, goal.pitch + (fixed ? 0 : hand.pitch), e);
    now.away = Math.exp(lerp(Math.log(from.away), Math.log(goal.away * (fixed ? 1 : hand.zoom)), e)); // as far again looks as fast again
    now.fov = lerp(from.fov, goal.fov, e);
    now.grow = lerp(from.grow, goal.grow, e);
    const is = (what: Look) => (kind === what ? e : solar.before.look === what ? 1 - e : 0);
    const [close, transit, shifting] = [is("near"), is("transit"), is("star")];

    all.scale.setScalar(SCALE * now.grow);
    all.rotation.set(0, now.yaw, 0.36 * (1 - smooth(k)), "ZYX"); // across the hall they are tipped to whoever comes in
    this.plate.rotation.y = now.yaw;

    much.veil.value = (0.7 + 0.1 * Math.max(close, transit)) * smooth(k); // the hall stays a room: the user found 0.9 too dark
    much.night.value = 1 - smooth(k);
    much.sky.value = 0.85 * smooth(k) * (1 - 0.6 * shifting);
    much.corona.value = (0.7 + 0.3 * k) * (1 - 0.72 * transit) * (chosen === "sun" ? 1 - 0.4 * close : 1 - 0.82 * close);
    much.pixels.value = Math.min(2, devicePixelRatio) * 1.15;
    much.star.value = shifting;
    this.mirrored.lit.value = k;

    for (const { geometry, body, days } of this.trails) {
      const back = days * (solar.pace < 0 ? -1 : 1);
      look.lay(geometry, (part) => placeOf(body, day - part * back));
    }

    this.spin += dt * Math.min(1, Math.abs(solar.going ? solar.rate : 0) * 40) * (solar.pace < 0 ? -1 : 1);
    for (const one of this.ones) {
      const { body, ball, label, at } = one;
      const wanted = kind === "star" ? body === "sun" || body === "earth" : kind === "transit" ? body === "sun" || body === "venus" : true;
      one.here = kind === "transit" && !wanted ? 1 - transit : toward(one.here, wanted ? 1 : 0, dt * 1.4);
      const p = placeOf(body, day);
      at.set(p.x, p.y, p.z);
      ball.position.copy(at);
      // Before the Sun, Venus looks as small as it does from here: the model's own sizes would hide the Sun.
      one.size = SIZE[body] * smooth(one.here) * (body === "venus" ? lerp(1, 0.12, transit) : 1) * (body === "earth" ? lerp(1, 0.8, shifting) : 1) * lerp(1.45, 1, smooth(k));
      ball.scale.setScalar(Math.max(1e-6, one.size));
      ball.visible = one.here > 0.01;
      if (body !== "sun") ball.rotation.y = this.spin * LOOKS[body].spin * 3 + SIZE[body] * 900;
      one.lamp.value = 1 - 0.75 * close - transit * 0.9;
      const lines = one.here * (1 - transit) * (body === chosen ? 1 - 0.9 * close : 1); // its own way would run through it
      one.way.value = 0.36 * lines * (1 - 0.45 * close);
      one.trail.value = 0.9 * lines * (1 - 0.7 * close) * (body === "earth" ? 1 - 0.7 * shifting : 1);

      label.sprite.position.copy(at);
      const over = body === "mercury"; // it is always close to another, whose name is below
      const edge = one.size * (body === "saturn" ? 1.25 : 1);
      label.sprite.center.set(0.5, over ? -(edge + 0.0002) / label.sprite.scale.y : 1 + (edge + 0.0006) / label.sprite.scale.y);
      const named = body === "moon" || body === "sun" ? shifting * (body === "sun" ? 1 : 0) : 1;
      (label.sprite.material as THREE.SpriteMaterial).opacity = 0.95 * named * k * one.here * (1 - close) * (1 - transit);
      label.sprite.visible = (label.sprite.material as THREE.SpriteMaterial).opacity > 0.01;
    }

    // Jupiter's moons are only there for one who comes close.
    const moonlit = kind === "near" && chosen === "jupiter" ? e : solar.before.look === "near" && solar.before.body === "jupiter" ? 1 - e : 0;
    const jupiter = this.ones[BODIES.indexOf("jupiter")].at;
    MOONS.forEach(({ days, far, size: s }, i) => {
      const { x, z } = on(SIZE.jupiter * far, (2 * Math.PI * day) / days + i * 1.7);
      moons[i].visible = moonlit > 0.01;
      moons[i].position.set(jupiter.x + x, jupiter.y, jupiter.z + z);
      moons[i].scale.setScalar(Math.max(1e-6, SIZE.jupiter * s * moonlit));
    });

    // The near star, the line to it from the Earth, and where that ends among the far ones.
    star.star.visible = star.mark.visible = shifting > 0.01;
    if (shifting > 0.01) {
      const right = on(1, STAR.way - Math.PI / 2);
      const wall = on(STAR.wall, STAR.way);
      const s = on(starAt(solar.far), STAR.way);
      star.star.position.set(s.x, 0, s.z);
      star.star.scale.setScalar(Math.max(1e-6, shifting));
      const january = day - ((longitude("earth", day) - STAR.way - Math.PI / 2 + 7 * Math.PI) % (2 * Math.PI) - Math.PI) * (365.256 / (2 * Math.PI));
      star.beams.forEach(({ geometry, much: amount }, i) => {
        const d = i === 0 ? day : january + (i - 1) * 182.6;
        const a = placeOf("earth", d);
        const aside = shiftOf(d, solar.far);
        const b = { x: wall.x + right.x * aside, y: 0, z: wall.z + right.z * aside };
        look.lay(geometry, (part) => ({ x: lerp(a.x, b.x, part), y: 0, z: lerp(a.z, b.z, part) }));
        amount.value = shifting * (i ? 0.4 : 0.95);
        if (i === 0) star.mark.position.set(b.x, 0, b.z);
      });
    } else star.beams.forEach((b) => (b.much.value = 0));

    // And the eyes: on the hall's side of the table, looking at it from there however it is turned.
    this.group.updateWorldMatrix(true, true);
    v.copy(now.at).applyMatrix4(all.matrixWorld);
    solarEye.k = smooth(k);
    solarEye.position.set(v.x - Math.cos(now.pitch) * now.away, v.y + Math.sin(now.pitch) * now.away, v.z);
    solarEye.quaternion.setFromEuler(new THREE.Euler(-now.pitch, -Math.PI / 2, 0, "YXZ"));
    solarEye.fov = now.fov;
    solarEye.near = clamp(now.away * 0.07, 0.003, 0.1);
  }

  /** Where all of it is to this camera, just before it is drawn. */
  private aim(camera: THREE.Camera) {
    const { light, all, ringed, ones, mirrored } = this;
    const seen = (p: THREE.Vector3, of: THREE.Object3D) => p.applyMatrix4(of.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    seen(light.uSun.value.copy(ones[0].at), all);
    seen(light.uMiddle.value.set(0, 0, 0), all);
    light.uUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    const scale = all.scale.x;
    ones.forEach(({ at, size }, i) => {
      seen(this.v.copy(at), all);
      mirrored.balls.value[i].set(this.v.x, this.v.y, this.v.z, size * scale);
    });
    const saturn = ones[BODIES.indexOf("saturn")];
    seen(ringed.middle.value.copy(saturn.at), all);
    ringed.axis.value.set(0, 1, 0).applyQuaternion(saturn.ball.getWorldQuaternion(new THREE.Quaternion())).transformDirection(camera.matrixWorldInverse);
    ringed.size.value = saturn.size * scale;
  }

  /** The body under a pointer, a little more generously than it is drawn. */
  pick(ray: THREE.Ray): Body | null {
    const ball = new THREE.Sphere();
    const hit = new THREE.Vector3();
    let best: { body: Body; far: number } | null = null;
    for (const { body, ball: mesh, size, here } of this.ones) {
      if (here < 0.5) continue;
      mesh.getWorldPosition(ball.center);
      ball.radius = Math.max(FINGER * ball.center.distanceTo(ray.origin), size * this.all.scale.x);
      if (!ray.intersectSphere(ball, hit)) continue;
      // Of two that are both under a finger, the one its middle is nearer to.
      const far = ray.distanceToPoint(ball.center) / ball.radius;
      if (!best || far < best.far) best = { body, far };
    }
    return best?.body ?? null;
  }
  /** Can this one be led along its way, as things are? */
  leads = (body: Body, solar: Solar) => solar.look === "all" ? body !== "sun" && body !== "moon" : solar.look === "star" && body === "earth";

  /** Where a pointer falls on the plane they move in, in the model's own lengths. */
  over(ray: THREE.Ray): { x: number; z: number } | null {
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), this.all.getWorldPosition(new THREE.Vector3()));
    const at = ray.intersectPlane(plane, new THREE.Vector3());
    return at && this.all.worldToLocal(at);
  }

  dispose() {
    this.gone = true;
    solarEye.k = 0;
    this.things.forEach((t) => t.dispose());
  }
}
