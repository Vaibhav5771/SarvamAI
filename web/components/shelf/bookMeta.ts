/* The API knows only title, source and page count. Authors and editions
   for the seeded Gutenberg titles live here (ids match api/seed.py); an
   unknown title, such as a future upload, simply shows less. */

export type Treatment = "italic" | "caps" | "initial" | "roman" | "plain";

export type BookMeta = {
  author: string;
  edition: string;
  gutenbergId: number;
  treatment: Treatment;
};

const BOOK_META: Record<string, BookMeta> = {
  Meditations: { author: "Marcus Aurelius", edition: "Casaubon translation", gutenbergId: 2680, treatment: "italic" },
  "The Art of War": { author: "Sun Tzu", edition: "Translated by Lionel Giles", gutenbergId: 132, treatment: "caps" },
  Walden: { author: "Henry David Thoreau", edition: "Project Gutenberg", gutenbergId: 205, treatment: "initial" },
  "The Prince": { author: "Niccolò Machiavelli", edition: "Translated by W. K. Marriott", gutenbergId: 1232, treatment: "roman" },
};

export const metaFor = (title: string): BookMeta | undefined => BOOK_META[title];
