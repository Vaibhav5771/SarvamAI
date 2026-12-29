/** Whole books read out by LibriVox's volunteers: free, and sent by archive.org, so our own server and its credits have
    no part in it. A recording has parts of its own, which are not our pages; so its place is kept apart from the bookmark. */

export type Part = { title: string; seconds: number; url: string };
export type Place = { part: number; at: number };

const KEPT = "smriti:recordings";
const START: Place = { part: 1, at: 0 };

function all(): Record<string, Place> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEPT) ?? "null");
    return kept && typeof kept === "object" ? (kept as Record<string, Place>) : {};
  } catch {
    return {};
  }
}

/** Where they stopped listening to a book on this device. */
export function placeOf(book: number): Place {
  const kept = all()[book];
  return kept && kept.part >= 1 && kept.at >= 0 ? kept : START;
}

export function keepPlace(book: number, place: Place) {
  try {
    localStorage.setItem(KEPT, JSON.stringify({ ...all(), [book]: place }));
  } catch {
    // a browser that keeps nothing: it begins again the next time
  }
}

/** The part being read out about `share` (0 to 1) of the way through the book. The parts don't know our pages, so it is a good guess. */
export function partNear(parts: Part[], share: number): number {
  let left = Math.min(Math.max(share, 0), 1) * parts.reduce((sum, p) => sum + p.seconds, 0);
  const i = parts.findIndex((p) => (left -= p.seconds) < 0);
  return i < 0 ? parts.length : i + 1;
}
