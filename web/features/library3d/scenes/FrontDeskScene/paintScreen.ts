import type { CanvasTexture } from "three";

/** The computer's screen as it is seen from across the hall; without words while a book stands before it. At the desk the page's own UploadScreen lies over it. */
export function paintScreen(texture: CanvasTexture<HTMLCanvasElement>, words: boolean) {
  const { width: W, height: H } = texture.image;
  const c = texture.image.getContext("2d");
  if (!c) return;
  const css = getComputedStyle(document.documentElement);
  const colour = (name: string) => css.getPropertyValue(name).trim();
  c.fillStyle = colour("--tablet");
  c.fillRect(0, 0, W, H);
  // the glow of .desk-glow, a little stronger, as it is far away
  for (const [name, x, y, r, strength] of [["violet", 1, 0, 0.6, 46], ["blue", 0, 1, 0.5, 36], ["magenta", 1, 1, 0.4, 20]] as const) {
    const g = c.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * r);
    g.addColorStop(0, `color-mix(in oklab, ${colour(`--sphere-${name}`)} ${strength}%, transparent)`);
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  if (words) {
    c.fillStyle = "#fff";
    c.textBaseline = "middle";
    c.font = `600 ${W * 0.1}px ${css.getPropertyValue("--font-geist-sans").trim() || "sans-serif"}`;
    c.letterSpacing = `${-W * 0.0035}px`;
    c.fillText("Bring your", W * 0.08, H * 0.4);
    c.fillText("own book", W * 0.08, H * 0.58);
  }
  texture.needsUpdate = true;
}
