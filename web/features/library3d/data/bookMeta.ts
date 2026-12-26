/** The API knows only title, source and page count. Authors in full and editions of the seeded Gutenberg titles live
    here (they match api/seed.py); an unknown title simply shows less. */
const BOOK_META: Record<string, { author: string; edition: string }> = {
  Meditations: { author: "Marcus Aurelius", edition: "Casaubon translation" },
  "The Art of War": { author: "Sun Tzu", edition: "Translated by Lionel Giles" },
  Walden: { author: "Henry David Thoreau", edition: "Project Gutenberg" },
  "The Prince": { author: "Niccolò Machiavelli", edition: "Translated by W. K. Marriott" },
};

/** The books that come with their text. */
export const READABLE = Object.keys(BOOK_META);

export const metaFor = (title: string) => BOOK_META[title] as { author: string; edition: string } | undefined;
