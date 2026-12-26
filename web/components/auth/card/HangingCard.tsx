"use client";

import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";

import { doorOnScreen } from "@/features/library3d/CameraController/framing";

import type { CardFace } from "./cardFace";
import { LibraryCard } from "./LibraryCard";
import { offerCard } from "./present";

const SWING = { type: "spring", stiffness: 42, damping: 3.4, mass: 1 } as const;
const HOME = { type: "spring", stiffness: 220, damping: 22 } as const;
const TAKEN = 90; // pixels off the hook before it counts as taken

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The card on its strap. It drops in, sways when it is written on, and can be
    pulled off by hand; `onTake` hears of that. A button elsewhere does the same,
    so this is never the only way. */
export function HangingCard({ face, onTake }: { face: CardFace; onTake?: () => void }) {
  const still = useReducedMotion();
  const hook = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; rest: number } | null>(null);
  const [issued, setIssued] = useState<CardFace | null>(null);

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
      drop.set(0);
      angle.set(0);
      x.set(0);
      y.set(0);
      scale.set(1);
      opacity.set(1);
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

  useEffect(
    () =>
      offerCard(async (next) => {
        const box = card.current?.getBoundingClientRect();
        if (!box?.width) return;
        const panel = card.current?.closest<HTMLElement>("[data-entrance-card]");
        if (panel) panel.inert = true;
        try {
          setIssued(next);
          animate(angle, 0, { duration: 0.2 });
          await wait(420); // long enough to see the number arrive
          const door = doorOnScreen(innerWidth, innerHeight);
          const go = { duration: 0.6, ease: [0.5, 0, 0.3, 1] } as const;
          animate(opacity, 0, { duration: 0.18, delay: 0.42 });
          animate(scale, 0.09, go);
          animate(x, door.x - (box.left + box.width / 2), go);
          await animate(y, door.y - box.top, go);
        } finally {
          if (panel) panel.inert = false;
        }
      }),
    [angle, x, y, scale, opacity],
  );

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
      <motion.div className="hanging-arm" style={{ rotate: angle, y: drop }}>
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
          <LibraryCard face={{ ...face, ...issued }} stamped={!!issued} />
        </motion.div>
      </motion.div>
    </div>
  );
}
