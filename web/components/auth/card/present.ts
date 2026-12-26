import type { CardFace } from "./cardFace";

/* The last thing before the walk: the card on show gets its number and goes to
   the door. Whatever happens here, signing in carries on. */

type Presenter = (issued: CardFace) => Promise<void>;
const LIMIT_MS = 1400;

let presenter: Presenter | null = null;
let run: Promise<void> | null = null;

/** The hanging card on the page in view offers itself. */
export function offerCard(next: Presenter) {
  presenter = next;
  return () => {
    if (presenter === next) presenter = null;
  };
}

export function presentCard(issued: CardFace): Promise<void> {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Without the live library there is no door to take it to.
  if (!presenter || still || !document.querySelector('[data-drawn="true"]')) return Promise.resolve();
  run ??= Promise.race([presenter(issued), new Promise<void>((r) => setTimeout(r, LIMIT_MS))])
    .catch(() => {})
    .finally(() => {
      run = null;
    });
  return run;
}
