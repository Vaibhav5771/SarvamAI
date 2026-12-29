import type { Genre } from "../../CameraController/hall";
import names from "../../data/books.json" with { type: "json" };
import hall from "../../data/interior.json" with { type: "json" };
import spines from "../../data/spines.json" with { type: "json" };
import { doorAt } from "./doors.ts";

/** One book with its title on the spine. Its place is where the bake stood it, in the cabinet's own coordinates:
    x is the middle of the spine, y its foot, `front` how far out the spine stands. */
export type Book = { id: number; title: string; author: string; x: number; y: number; w: number; h: number; d: number; front: number; dark: boolean; shelf: number; /** one the reader brought */ own?: Upload };

/** What the library keeps of a book a reader brought; `genre` is one of the hall's ids. */
export type Upload = { book_id: number; title: string; author: string; genre: string; about: string; n_pages: number };

/** Every book stands this far back: tools/library-model/interior.py, `fill`. */
export const BACK = 0.065 - hall.cabinet.depth / 2;
export const BASE = 0.13;
const EDGE = 0.0008; // less than half the gap between two books

/** A cabinet's titled books, about as many behind each door; the longest titles go on the tallest. The spines left over have no
    title and stay on the shelf. A book's id is its place in this list. */
export function booksOf({ id, width, bays, height, shelves }: Genre): Book[] {
  const key = id as keyof typeof names;
  const titles = [...names[key]].sort((a, b) => b.join().length - a.join().length);
  const step = (height - hall.cabinet.sign - BASE) / shelves;
  const tallest = [...spines[key]].sort((a, b) => b[3] - a[3]);
  const taken = new Map<number, number>(); // by door
  const turn = new Map(tallest.map((s) => {
    const door = doorAt({ width, bays }, s[0]);
    taken.set(door, (taken.get(door) ?? 0) + 1);
    return [s, taken.get(door)!];
  }));
  return tallest
    .sort((a, b) => turn.get(a)! - turn.get(b)!)
    .slice(0, titles.length)
    .sort((a, b) => b[3] - a[3])
    .map(([x, y, w, h, front, dark], i) => ({
      id: i, title: titles[i][0], author: titles[i][1], x, y, w, h, d: front - BACK, front, dark: !!dark,
      shelf: shelves - Math.round((y - BASE) / step), // counted from the top
    }));
}

/** The book whose spine, top or side the point is on. */
export const bookAt = (list: Book[], x: number, y: number) =>
  list.find((b) => Math.abs(x - b.x) <= b.w / 2 + EDGE && y >= b.y - EDGE && y <= b.y + b.h + EDGE) ?? null;
