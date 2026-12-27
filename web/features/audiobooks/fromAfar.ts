import type { CanvasTexture } from "three";

import type { Audiobook } from "./catalogue";
import { paintCover } from "./paintCover";

/** The tablet as it is seen from across the hall, where it is a few pixels wide: the glow and the books of Welcome.tsx,
    which takes its place as the reader walks up to it. */
export function paintFromAfar(texture: CanvasTexture<HTMLCanvasElement>, books: Audiobook[], serif: string, hue: number) {
  const { width: W, height: H } = texture.image;
  const c = texture.image.getContext("2d");
  if (!c) return;
  const upright = H > W;
  const u = Math.min(W, H) / 100;
  const css = getComputedStyle(document.documentElement);
  const colour = (name: string) => css.getPropertyValue(name).trim();

  c.save();
  c.fillStyle = colour("--tablet");
  c.fillRect(0, 0, W, H);
  const middle = upright ? { x: W / 2, y: H * 0.31 } : { x: W * 0.735, y: H * 0.45 };
  c.filter = `hue-rotate(${hue}deg)`;
  const glows = [["blue", -46, 26, 92, 60], ["violet", -14, -30, 88, 72], ["magenta", 34, -12, 74, 58], ["coral", 30, 40, 62, 46], ["cyan", -40, 58, 52, 30]] as const;
  for (const [name, x, y, r, strength] of glows) {
    const [gx, gy] = [middle.x + x * u, middle.y + y * u];
    const g = c.createRadialGradient(gx, gy, 0, gx, gy, r * u);
    for (const [at, k] of [[0, 1], [0.35, 0.55], [0.7, 0.14], [1, 0]]) g.addColorStop(at, `color-mix(in oklab, ${colour(`--sphere-${name}`)} ${strength * k}%, transparent)`);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  c.filter = "none";

  // the covers, fanned like a hand of cards, the first in front
  const h = (upright ? 54 : 56) * u;
  const w = (h * 2) / 3;
  const sheet = document.createElement("canvas");
  sheet.width = Math.round(w);
  sheet.height = Math.round(h);
  const s = sheet.getContext("2d");
  const half = (books.length - 1) / 2;
  const order = books.map((_, i) => i).sort((a, b) => Math.abs(b - half) - Math.abs(a - half));
  for (const i of order) {
    if (!s) break;
    paintCover(s, sheet.width, sheet.height, books[i], serif);
    c.save();
    c.translate(middle.x, middle.y + h * 1.3);
    c.rotate((i - half) * 0.17);
    c.translate(0, -h * 1.3);
    c.shadowColor = "rgb(8 4 24 / 0.6)";
    c.shadowBlur = 7 * u;
    c.shadowOffsetY = 3 * u;
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, 1.6 * u);
    c.fill();
    c.shadowColor = "transparent";
    c.clip();
    c.drawImage(sheet, -w / 2, -h / 2, w, h);
    c.restore();
  }

  c.restore();
  texture.needsUpdate = true;
}
