import { MINE } from "../../data/cabinets.ts";
import hall from "../../data/interior.json" with { type: "json" };
import { BACK, BASE, type Book, type Upload } from "./books.ts";

/** Where the reader's own books stand in their cabinet, as plain numbers. The genres' places come from the bake; these are
    worked out here, by the same measures, as nobody knows beforehand what will be brought. */

const ROW = 8; // books to a door's width of shelf, so a few of them don't all hide in one corner
const GAP = 0.0015; // between neighbours, as the bake leaves it
const EYES = 1.5; // metres from the floor: the first shelf to be filled
const { width, height, bays, shelves } = MINE;
const { post, sign } = hall.cabinet;
export const STEP = (height - sign - BASE) / shelves;

export const seedOf = (text: string) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/** The cloth a book is bound in: one of its genre's colours. By its number, so it is the same on the desk, where its title is
    still being written, on the shelf and on the tablets. */
export function clothOf(id: number, genre: string) {
  const colours = (hall.genres.find((g) => g.id === genre) ?? MINE).books;
  return colours[id % colours.length];
}
const linear = (hex: string) => [1, 3, 5].map((i) => ((parseInt(hex.slice(i, i + 2), 16) / 255 + 0.055) / 1.055) ** 2.4);
/** Does this cloth want dark lettering? The bake's own rule. */
export const isPale = (cloth: string) => {
  const [r, g, b] = linear(cloth);
  return 0.21 * r + 0.72 * g + 0.07 * b > 0.1;
};

/** A book as thick as its pages make it, not standing anywhere yet. */
export function boundBook(upload: Upload, id: number): Book {
  const own = seedOf(upload.title);
  const front = 0.075 + ((own >> 5) % 5) * 0.006;
  return {
    id, title: upload.title, author: upload.author, own: upload, x: 0, y: 0, shelf: 0,
    w: 0.04 + 0.02 * Math.min(1, upload.n_pages / 500), h: 0.292 + ((own >> 9) % 7) * 0.009, d: front - BACK, front,
    dark: isPale(clothOf(upload.book_id, upload.genre)),
  };
}

/** Shelves by how near they are to a standing reader's eyes, counted from the lowest. */
const ORDER = Array.from({ length: shelves }, (_, i) => i).sort((a, b) => Math.abs(BASE + (a + 0.5) * STEP - EYES) - Math.abs(BASE + (b + 0.5) * STEP - EYES));

/** The reader's books on their shelves, in the order they came. */
export function shelved(uploads: Upload[]): Book[] {
  const bay = (width - 2 * post) / bays;
  let x = 0;
  return uploads.slice(0, ROW * bays * shelves).map((upload, i) => {
    const row = Math.floor(i / ROW);
    const shelf = ORDER[Math.floor(row / bays)];
    if (i % ROW === 0) x = -width / 2 + post + (row % bays) * bay + 0.05;
    const book = boundBook(upload, i);
    const at = { ...book, x: x + book.w / 2, y: BASE + shelf * STEP, shelf: shelves - shelf };
    x += book.w + GAP;
    return at;
  });
}
