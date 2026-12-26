import { stampCover } from "../library3d/scenes/InteriorScene/bookModel";
import type { Audiobook } from "./catalogue";

/** A book's own cover: the same stamped cloth as the one that stands on the hall's shelves. */
export function paintCover(c: CanvasRenderingContext2D, W: number, H: number, book: Pick<Audiobook, "id" | "title" | "author" | "cloth" | "dark">, family: string) {
  c.fillStyle = book.cloth;
  c.fillRect(0, 0, W, H);
  // the weave, and the light falling from the hinge outwards
  c.fillStyle = "rgb(255 255 255 / 0.035)";
  for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
  for (let x = 0; x < W; x += 3) c.fillRect(x, 0, 1, H);
  const light = c.createLinearGradient(0, 0, W, 0);
  for (const [at, tone] of [[0, "0 0 0 / 0.3"], [0.035, "0 0 0 / 0.05"], [0.05, "0 0 0 / 0.34"], [0.075, "255 255 255 / 0.14"], [0.3, "255 255 255 / 0.05"], [1, "0 0 0 / 0.16"]] as const) light.addColorStop(at, `rgb(${tone})`);
  c.fillStyle = light;
  c.fillRect(0, 0, W, H);
  stampCover(c, W, H, { id: book.id, title: book.title, author: book.author, dark: book.dark, x: 0, y: 0, w: 0, h: 0, d: 0, front: 0, shelf: 0 }, family);
}
