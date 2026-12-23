"use client";

import { useEffect, useRef } from "react";

// Low-res buffer. CSS blows it up with nearest-neighbour scaling, which is
// what gives the chunky pixel-art look instead of a smooth gradient.
const W = 160;
const H = 90;

export function ArcadeBackground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.imageSmoothingEnabled = false;

    // Deterministic PRNG so the skyline is identical on server reloads.
    let s = 7;
    const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;

    // Sky: banded gradient + 4x4 ordered (Bayer) dither to break up the seams.
    const bayer = [
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5],
    ];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const t = y / H + (bayer[y % 4][x % 4] / 16 - 0.5) * 0.08;
        g.fillStyle = t < 0.45 ? "#0b1026" : t < 0.7 ? "#141a3a" : "#1d2350";
        g.fillRect(x, y, 1, 1);
      }
    }

    // Crescent moon: a lit square with a sky-coloured square punched out of it.
    g.fillStyle = "#cfd4ff";
    g.fillRect(120, 14, 11, 11);
    g.fillStyle = "#141a3a";
    g.fillRect(116, 11, 11, 11);

    // Three parallax skyline bands, far to near.
    const bands = [
      { y: 52, color: "#232a5c", min: 8, max: 26, w: 9 },
      { y: 64, color: "#171c42", min: 10, max: 30, w: 12 },
      { y: 76, color: "#0d1130", min: 8, max: 22, w: 16 },
    ];
    for (const b of bands) {
      for (let x = 0; x < W; x += b.w) {
        const h = b.min + Math.floor(rnd() * (b.max - b.min));
        g.fillStyle = b.color;
        g.fillRect(x, b.y - h, b.w - 1, H - b.y + h);
        g.fillStyle = "#f2b33d";
        for (let wy = b.y - h + 3; wy < b.y + 8; wy += 4) {
          for (let wx = x + 2; wx < x + b.w - 3; wx += 3) {
            if (rnd() > 0.72) g.fillRect(wx, wy, 1, 2);
          }
        }
      }
    }
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0b1026]"
    >
      <canvas
        ref={ref}
        width={W}
        height={H}
        className="h-full w-full object-cover [image-rendering:pixelated]"
      />
      {/* CRT scanlines */}
      <div className="absolute inset-0 bg-[repeating-linear-gradient(to_bottom,transparent_0px,transparent_2px,rgba(0,0,0,.28)_3px,rgba(0,0,0,.28)_4px)]" />
      {/* Vignette, standing in for curved CRT glass */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,.65)_100%)]" />
    </div>
  );
}
