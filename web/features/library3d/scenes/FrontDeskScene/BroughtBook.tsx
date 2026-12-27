"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import type { DeskBook } from "@/features/uploads/state";

import type { InteriorTextures } from "../InteriorScene/assets";
import { LAMPLIGHT, printCover, scale, type Tone } from "../InteriorScene/bookModel";
import { bookLooks } from "../InteriorScene/looks";
import { boundBook, clothOf, isPale } from "../InteriorScene/ownBooks";
import { spineSheet } from "../InteriorScene/SpineTitles";
import { BookModel, BookRig } from "../OpenBookScene/BookModel";
import { LEANS } from "./models";

const TURNED = -1.32; // radians: its cover to the reader, and a little of its spine
const SHEETS = 5;
const TRIP = 1.1; // seconds a sheet flies from the screen to the book
const PAPER = "#d8cdb8";

type Props = { book: DeskBook; textures: InteriorTextures; /** the middle of its cover, and of the screen its pages come from */ at: THREE.Vector3; from: THREE.Vector3; height: number };

/** The reader's PDF becoming a book: it lies open while its pages come out of the computer, shuts, and takes its title as it is written. */
export function BroughtBook({ book, textures, at, from, height }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const looks = useMemo(() => bookLooks(textures), [textures]);
  const cloth = clothOf(book.id, book.genre);
  const rig = useMemo(() => {
    const bound = { ...boundBook({ book_id: 0, title: "", author: "", genre: "", about: "", n_pages: book.pages || 200 }, 0), h: 0.31, d: 0.21 };
    const tone = scale(new THREE.Color(cloth).toArray() as Tone, 0.62);
    const face = [0.8, 0.8, 1, 1].map((k) => scale(tone, k));
    return new BookRig(bound, { faces: () => ({ spine: face, top: Array<Tone>(4).fill(scale(LAMPLIGHT as Tone, 0.4)), left: null, right: null }) }, 1);
  }, [book.pages, cloth]);
  useEffect(() => () => rig.dispose(), [rig]);

  const written = useMemo(() => ({ ...rig.book, title: book.title || " ", author: book.author, dark: isPale(cloth) }), [rig, book.title, book.author, cloth]);
  useEffect(() => {
    let gone = false;
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-literata").trim() || "serif";
    const sheet = spineSheet([written], family);
    const draw = () => {
      if (gone) return;
      printCover(rig.stamp, written, family);
      looks.stamp(rig.stamp);
      looks.share(sheet);
      invalidate();
    };
    draw();
    document.fonts.load(`600 64px ${family}`).then(draw, () => {});
    return () => {
      gone = true;
      sheet.dispose();
    };
  }, [rig, written, looks, invalidate]);

  const group = useRef<THREE.Group>(null);
  const way = useRef({ here: 0, cover: 1, stamped: 0, gone: 0 });
  const place = useMemo(
    () => () => {
      const self = group.current;
      if (!self) return;
      const { here, cover, stamped, gone } = way.current;
      rig.pose({ cover, turned: 0, leaf: null, last: 0 });
      rig.light(1, 1, cover);
      looks.set(1.2, stamped);
      const { h, d } = rig.book;
      const size = (height / h) * (0.7 + 0.3 * here) * (1 - 0.2 * cover); // open it is twice as wide
      const turn = THREE.MathUtils.lerp(TURNED, -Math.PI / 2, cover);
      self.quaternion.copy(LEANS).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn));
      // Its own origin is the foot of the spine. Lying open, the hinge is in the middle.
      const middle = new THREE.Vector3(0, h / 2, (-d / 2) * (1 - cover)).multiplyScalar(size).applyQuaternion(self.quaternion);
      self.position.copy(at).sub(middle);
      self.position.y += 0.05 * (1 - here) - 0.1 * height * cover + 0.75 * gone * gone;
      self.scale.setScalar(size);
      self.visible = here > 0.01 && gone < 0.99;
      invalidate();
    },
    [rig, looks, at, height, invalidate],
  );
  useLayoutEffect(place, [place]);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tl = gsap.timeline({ onUpdate: place });
    tl.to(way.current, { here: 1, duration: 0.6, ease: "power3.out" }, 0);
    tl.to(way.current, { cover: book.open ? 1 : 0, duration: 1.1, ease: "power2.inOut" }, book.open ? 0 : 0.25);
    tl.to(way.current, { stamped: book.open ? 0 : 1, duration: 0.6 }, book.open ? 0 : 1.1);
    tl.to(way.current, { gone: book.leaving ? 1 : 0, duration: book.leaving ? 1.3 : 0.01, ease: "power1.in" }, 0);
    if (still) tl.progress(1);
    return () => void tl.kill();
  }, [place, book.open, book.leaving]);

  const sheets = useRef<(THREE.Mesh | null)[]>([]);
  const clock = useRef(0);
  const flying = book.open;
  useFrame((_, dt) => {
    if (!flying) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    clock.current += Math.min(0.05, dt);
    const { d } = rig.book;
    const small = (0.8 * height) / rig.book.h;
    const to = at.clone().add(new THREE.Vector3((small * d) / 2, -0.1 * height, 0.012).applyQuaternion(LEANS));
    sheets.current.forEach((m, i) => {
      if (!m) return;
      const t = (clock.current / TRIP + i / SHEETS) % 1;
      const e = THREE.MathUtils.smootherstep(t, 0, 1);
      m.visible = !still && way.current.here > 0.9;
      m.position.lerpVectors(from, to, e);
      m.position.y += 0.07 * Math.sin(Math.PI * e);
      m.position.z += 0.05 * Math.sin(Math.PI * e) + 0.004;
      m.quaternion.copy(LEANS).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 * Math.sin(Math.PI * e), -0.9 * Math.sin(Math.PI * e), 0.16 * Math.sin(Math.PI * e))));
      m.scale.setScalar(small * THREE.MathUtils.lerp(0.3, 1, Math.min(1, e * 1.3)));
    });
    invalidate();
  });

  return (
    <>
      <group ref={group}>
        <BookModel rig={rig} looks={looks} />
      </group>
      {flying &&
        Array.from({ length: SHEETS }, (_, i) => (
          <mesh
            key={i}
            visible={false}
            ref={(m) => {
              sheets.current[i] = m;
            }}
          >
            <planeGeometry args={[rig.book.d * 0.94, rig.book.h * 0.96]} />
            <meshBasicMaterial color={PAPER} side={THREE.DoubleSide} />
          </mesh>
        ))}
    </>
  );
}
