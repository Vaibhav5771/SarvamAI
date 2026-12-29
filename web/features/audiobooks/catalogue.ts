import type { Genre } from "../library3d/CameraController/hall.ts";
import { clothOf, isPale } from "../library3d/scenes/InteriorScene/ownBooks.ts";
import { metaFor } from "../library3d/data/bookMeta.ts";
import names from "../library3d/data/books.json" with { type: "json" };
import hall from "../library3d/data/interior.json" with { type: "json" };

export type Stored = { book_id: number; title: string; n_pages: number; /** the first page of the book itself, after introductions */ begins?: number; progress?: { last_page: number; max_page: number } | null; /** brought by the reader, with what they wrote on its card */ own?: boolean; author?: string | null; genre?: string | null; about?: string | null; /** false: kept on their shelf only */ audiobook?: boolean; /** there is a free recording of the whole of it */ recorded?: boolean };
export type Audiobook = {
  id: number;
  title: string;
  author: string;
  genre: string;
  pages: number;
  /** where the reader left it, by eye or by ear; null when that is still before its beginning */
  page: number | null;
  begins: number;
  /** the cloth of its cover, and whether that wants dark lettering */
  cloth: string;
  dark: boolean;
  /** what its own card says it is about; the others are asked for */
  about?: string;
  /** there is a free recording of the whole of it, in English */
  recorded?: boolean;
};

const OTHER = "Your books";

/** 0 black, 1 white. */
const brightness = (hex: string) => [0.3, 0.59, 0.11].reduce((sum, k, i) => sum + k * (parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255), 0);

function shelfOf(title: string): { genre: Genre; author: string } | null {
  for (const genre of hall.genres) {
    const own = (names as unknown as Record<string, [string, string][]>)[genre.id]?.find(([t]) => t.toLowerCase() === title.toLowerCase());
    if (own) return { genre, author: own[1] };
  }
  return null;
}

const placeIn = (b: Stored) => ({ pages: b.n_pages, page: (b.progress?.last_page ?? 0) > (b.begins ?? 1) ? b.progress!.last_page : null, begins: b.begins ?? 1 });

/** Every book Smriti has the text of can be heard: import one, and it is here by itself. Its author, genre and
    the colour of its cloth come from the hall's shelves. */
export function audiobooks(stored: Stored[]): Audiobook[] {
  return stored
    .filter((b) => b.n_pages > 0 && b.audiobook !== false)
    .map((b) => {
      if (b.own) {
        const cloth = clothOf(b.book_id, b.genre ?? "");
        return { ...placeIn(b), id: b.book_id, title: b.title, author: b.author ?? "", genre: OTHER, cloth, dark: isPale(cloth), about: b.about ?? "" };
      }
      const shelf = shelfOf(b.title);
      const colours = (shelf?.genre ?? hall.genres[0]).books;
      const cloth = colours[[...b.title].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % colours.length];
      return {
        id: b.book_id, title: b.title, author: b.author ?? metaFor(b.title)?.author ?? shelf?.author ?? "", genre: shelf?.genre.label ?? OTHER,
        ...placeIn(b), cloth, dark: brightness(cloth) > 0.55, recorded: b.recorded,
      };
    });
}

export const genresOf = (books: Audiobook[]) => [...new Set(books.map((b) => b.genre))].sort((a, b) => Number(a === OTHER) - Number(b === OTHER) || a.localeCompare(b));
