"use client";

import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";

import type { CardFace } from "./cardFace";
import { LibraryCard } from "./LibraryCard";
import { offerCard } from "./present";

const SWING = { type: "spring", stiffness: 42, damping: 3.4, mass: 1 } as const;
const HOME = { type: "spring", stiffness: 220, damping: 22 } as const;
const WRITE_MS = 300; // from one line of the card to the next
const TAKEN = 90; // pixels off the hook before it counts as taken

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The card on its strap. It drops in, sways when it is written on, and can be
    pulled off by hand; `onTake` hears of that. A button elsewhere does the same,
    so this is never the only way. Once its reader is signed in, it is filled in,
    issued, and comes to them. */
export function HangingCard({ face, onTake }: { face: CardFace; onTake?: () => void }) {
  const still = useReducedMotion();
  const hook = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; rest: number } | null>(null);
  const [issued, setIssued] = useState<{ face: CardFace; stamped: boolean } | null>(null);

  const drop = useMotionValue(0);
  const angle = useMotionValue(0);
  const twist = useSpring(useTransform(angle, (a) => a * -0.3), { stiffness: 60, damping: 5 });
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const opacity = useMotionValue(1);

  // Drop in, each time the page is shown.
  useLayoutEffect(() => {
    if (still) return;
    drop.set(-460);
    angle.set(-9);
    const down = animate(drop, 0, { type: "spring", stiffness: 90, damping: 13 });
    const sway = animate(angle, 0, SWING);
    return () => {
      down.stop();
      sway.stop();
      // Next keeps a hidden page: put the card back on its hook for the next visit.
      // `jump` also stops whatever was still moving it.
      drop.jump(0);
      angle.jump(0);
      x.jump(0);
      y.jump(0);
      scale.jump(1);
      opacity.jump(1);
      setIssued(null);
    };
  }, [still, drop, angle, x, y, scale, opacity]);

  // Writing on a hanging card makes it sway.
  const written = `${face.name ?? ""}|${face.email ?? ""}|${face.language ?? ""}`;
  const before = useRef(written);
  useEffect(() => {
    if (before.current === written) return;
    before.current = written;
    if (still || grab.current) return;
    animate(angle, 0, { ...SWING, velocity: (written.length % 2 ? 1 : -1) * 16 });
  }, [written, still, angle]);

  // What hangs here now, for the moment it is issued: only what is missing gets written.
  const hanging = useRef(face);
  useEffect(() => {
    hanging.current = face;
  }, [face]);

  // Signed in: the blanks are filled one by one, the card is stamped, and it comes to the reader.
  useEffect(() => {
    let gone = false;
    const withdraw = offerCard(async (next, photo) => {
      const el = card.current;
      if (!el?.offsetWidth) return;
      const panel = el.closest<HTMLElement>("[data-entrance-card]");
      if (panel) panel.inert = true;
      try {
        grab.current = null;
        const written: CardFace = {};
        const write = (part: CardFace, stamped = false) => {
          Object.assign(written, part);
          setIssued({ face: { ...written }, stamped });
          animate(angle, 0, { ...SWING, velocity: Object.keys(written).length % 2 ? 9 : -9 });
        };
        await wait(180);
        for (const part of ["name", "email", "language", "number"] as const) {
          if (gone) return;
          if (!next[part] || next[part] === hanging.current[part]) continue;
          write({ [part]: next[part] });
          await wait(WRITE_MS);
        }
        const portrait = await photo;
        if (gone) return;
        if (portrait && portrait !== hanging.current.photo) {
          write({ photo: portrait });
          await wait(WRITE_MS + 120);
        }
        if (gone) return;
        write({ issued: next.issued }, true);
        animate(scale, [1, 0.965, 1], { duration: 0.26 });
        await wait(620); // long enough to see the stamp land
        if (gone) return;

        // Off the hook and up to the reader, until it fills their view.
        animate(angle, 0, { duration: 0.3 });
        const box = el.getBoundingClientRect();
        const [w, h] = [el.offsetWidth, el.offsetHeight];
        const wide = document.documentElement.clientWidth; // without a scrollbar, if there is one
        const near = Math.min((wide * 0.86) / w, (innerHeight * 0.84) / h, 440 / w);
        const past = near * 1.7;
        const come = { duration: 0.95, ease: [0.45, 0, 0.15, 1] } as const;
        animate(x, x.get() + wide / 2 - (box.left + box.width / 2), come);
        animate(scale, near, come);
        // It grows from its slot (4% down), so its middle hangs 46% of its height below that.
        await animate(y, y.get() + innerHeight / 2 - near * 0.46 * h - (box.top + 0.04 * h), come);
        await wait(850); // time to read it
        if (gone) return;
        // Past the reader's shoulder, while the walk begins behind it.
        const pass = { duration: 0.6, ease: [0.5, 0, 0.9, 0.6] } as const;
        animate(scale, past, pass);
        animate(y, y.get() - (past - near) * 0.46 * h, pass);
        animate(opacity, 0, pass);
      } finally {
        if (panel) panel.inert = false;
      }
    });
    return () => {
      gone = true;
      withdraw();
    };
  }, [angle, x, y, scale, opacity]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (still || !hook.current || e.button) return;
    const h = hook.current.getBoundingClientRect();
    const dx = e.clientX - (h.left + h.width / 2);
    grab.current = { x: dx, y: 0, rest: Math.hypot(dx, e.clientY - h.top) };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!grab.current || !hook.current) return;
    const h = hook.current.getBoundingClientRect();
    const dx = e.clientX - (h.left + h.width / 2) - grab.current.x;
    const dy = Math.max(60, e.clientY - h.top);
    angle.set((-Math.atan2(dx, dy) * 180) / Math.PI);
    y.set(Math.max(0, Math.hypot(dx, dy) - grab.current.rest));
  }

  function onPointerUp() {
    if (!grab.current) return;
    grab.current = null;
    const taken = y.get() > TAKEN;
    animate(y, 0, HOME);
    animate(angle, 0, SWING);
    if (taken) onTake?.();
  }

  return (
    <div ref={hook} className="hanging-hook">
      <motion.div className="hanging-arm" data-issued={!!issued} style={{ rotate: angle, y: drop }}>
        <span aria-hidden className="hanging-strap">
          <span>Smriti</span>
        </span>
        <svg aria-hidden viewBox="0 0 40 46" className="hanging-clip">
          <path d="M13 1h14v9H13zM20 10v7M20 17a7 7 0 0 1 7 7v10a7 7 0 0 1-14 0v-7" />
        </svg>
        <motion.div
          ref={card}
          className="hanging-card"
          data-takeable={!!onTake && !still}
          style={{ rotate: twist, x, y, scale, opacity }}
          onPointerDown={onTake && onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <LibraryCard face={{ ...face, ...issued?.face }} fresh={issued?.face} stamped={issued?.stamped} complete={issued?.stamped} />
        </motion.div>
      </motion.div>
    </div>
  );
}
