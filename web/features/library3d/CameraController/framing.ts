/** From the reader's eye to the facade, metres. */
export const EYE = { x: 0, y: 1.65, z: 34 } as const;

export type Framing = { fov: number; offsetX: number; offsetY: number };

/** Card beside the door, or below it. Same rule as the wide media query in globals.css. */
export const isWide = (w: number, h: number) => (w >= 1024 && w >= h * 1.125) || (w >= 700 && w >= h * 1.25);

/* The eye stays level at 1.65 m, so walls stay upright, and the picture is slid
   instead of tilted, the way an architectural photographer shifts a lens.
   Wide screens show the whole building with the door left of the login card;
   narrow ones show the entrance tower standing just above the card. */
function layout(w: number, h: number) {
  const wide = isWide(w, h);
  const half = wide ? Math.max(33, 15.4 * (w / h)) : 16 + Math.max(0, w - 390) * 0.0105; // metres of facade each side
  // Pixels per metre at the facade; on short narrow screens the tower still has to fit above the card.
  const ppm = wide ? w / (2 * half) : Math.max(4, Math.min(w / (2 * half), (0.43 * h - 40) / 22.2));
  // The width of .card-panel in globals.css: the door stays clear of it.
  const clamp = (lo: number, v: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const panel = clamp(200, 0.172 * w, 256) + clamp(336, 0.27 * w, 416) + clamp(12, 0.025 * w, 48);
  const doorX = wide ? Math.min(0.45 * w, w - panel - 6 * ppm) : 0.5 * w;
  const groundY = wide ? 0.875 * h : 22.2 * ppm + 40;
  return { ppm, doorX, groundY };
}

/** Where the middle of the door leaves stands in the starting picture, in page pixels. */
export function doorOnScreen(w: number, h: number) {
  const { ppm, doorX, groundY } = layout(w, h);
  return { x: doorX, y: groundY - 2 * ppm };
}

export function frameExterior(w: number, h: number): Framing {
  const { ppm, doorX, groundY } = layout(w, h);
  const horizonY = groundY - EYE.y * ppm;
  return {
    fov: (2 * Math.atan(h / (2 * ppm) / EYE.z) * 180) / Math.PI,
    offsetX: w / 2 - doorX,
    offsetY: h / 2 - horizonY,
  };
}
