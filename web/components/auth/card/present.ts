import type { CardFace } from "./cardFace";

/* The last thing before the walk: the card on show is filled in, issued, and handed
   to the reader. Whatever happens here, signing in carries on. */

type Presenter = (issued: CardFace, photo: Promise<string | null>) => Promise<void>;
const LIMIT_MS = 7000;
const PHOTO_MS = 1500;

let presenter: Presenter | null = null;
let run: Promise<void> | null = null;

const after = <T>(ms: number, value: T) => new Promise<T>((r) => setTimeout(r, ms, value));

/** The hanging card on the page in view offers itself. */
export function offerCard(next: Presenter) {
  presenter = next;
  return () => {
    if (presenter === next) presenter = null;
  };
}

/** The reader's own photo once it can be shown, or the portrait drawn for their number, as in the account menu. */
async function portrait({ photo, number }: CardFace): Promise<string | null> {
  if (photo) {
    try {
      const img = new Image();
      img.src = photo;
      await img.decode();
      return photo;
    } catch {
      // Not to be had: draw one.
    }
  }
  return number ? (await import("./drawnPhoto")).drawnPhoto(number) : null;
}

export function presentCard(issued: CardFace): Promise<void> {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A tab nobody is looking at draws no frames, so nothing in it would ever finish moving.
  if (!presenter || still || document.hidden) return Promise.resolve();
  // Without a photo in time, the initials stay.
  const photo = Promise.race([portrait(issued).catch(() => null), after(PHOTO_MS, null)]);
  run ??= Promise.race([presenter(issued, photo), after(LIMIT_MS, undefined)])
    .catch(() => {})
    .finally(() => {
      run = null;
    });
  return run;
}
