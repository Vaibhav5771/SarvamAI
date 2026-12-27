/** The tablet as the page around the picture sees it. No three.js here: the login page loads this. */

type Colour = [number, number, number];
export type DeskLook = {
  /** what the hall's state calls this place; genres are the others */
  id: string;
  name: string;
  /** how far the glow on its screen is turned from Smriti's own colours, in degrees */
  hue: number;
  /** linear, and as they look: the lamps are neutral. The tablet and its stand, the headphones' cups, their cushions, and their metal */
  tablet: Colour;
  /** the frame around the screen */
  frame: Colour;
  shell: Colour;
  leather: Colour;
  metal: Colour;
};

/* Inside, against the ear, only black or white; the colour is all outside. */
const BLACK: Colour = [0.014, 0.014, 0.016];
const WHITE: Colour = [0.84, 0.84, 0.83];
/** The four seats of the two reading tables, two to a table, the far one first. The same things stand at each,
    in its own colours. desk.ts knows where. */
export const DESKS: DeskLook[] = [
  { id: "audiobooks-1", name: "Orange", hue: 0, tablet: [0.035, 0.035, 0.036], frame: [0.012, 0.012, 0.014], shell: [0.95, 0.15, 0.008], leather: BLACK, metal: [0.95, 0.5, 0.14] },
  { id: "audiobooks-2", name: "Blue", hue: -38, tablet: [0.01, 0.09, 0.62], frame: [0.006, 0.06, 0.42], shell: [0.01, 0.085, 0.65], leather: WHITE, metal: [0.8, 0.8, 0.8] },
  { id: "audiobooks-3", name: "Green", hue: -112, tablet: [0.004, 0.27, 0.13], frame: [0.003, 0.18, 0.085], shell: [0.004, 0.3, 0.13], leather: WHITE, metal: [0.95, 0.6, 0.18] },
  { id: "audiobooks-4", name: "Red", hue: 62, tablet: [0.62, 0.008, 0.035], frame: [0.42, 0.005, 0.024], shell: [0.66, 0.006, 0.03], leather: BLACK, metal: [1, 0.55, 0.4] },
];
/** Which seat an id of the hall's state means; null when it is a genre, or nothing. */
export const deskOf = (id: string | null) => {
  const at = DESKS.findIndex((d) => d.id === id);
  return at < 0 ? null : at;
};

/** A 16:10 tablet, upright on an upright screen. */
export const TABLET = { long: 0.34, short: 0.2125, bezel: 0.009, thick: 0.009 };

export const isUpright = (aspect: number) => aspect < 1;
export const tabletSize = (aspect: number) => (isUpright(aspect) ? { width: TABLET.short, height: TABLET.long } : { width: TABLET.long, height: TABLET.short });

/** How much of the picture the lit screen may take. */
const share = (aspect: number) => (isUpright(aspect) ? { width: 0.94, height: 0.79 } : { width: 0.84, height: 0.77 });

/** The lit screen in the picture of a seated reader, in pixels. It is seen squarely, so it is a plain rectangle in the
    middle, and the page can lay real controls over it. */
export function screenIn(width: number, height: number) {
  const aspect = width / height;
  const size = tabletSize(aspect);
  const most = share(aspect);
  const scale = Math.min((most.width * width) / size.width, (most.height * height) / size.height);
  return { width: size.width * scale, height: size.height * scale };
}
