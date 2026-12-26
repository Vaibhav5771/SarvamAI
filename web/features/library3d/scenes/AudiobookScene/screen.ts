/** The tablet as the page around the picture sees it. No three.js here: the login page loads this. */

/** What the hall's state calls this place; genres are the others. */
export const DESK = "audiobooks";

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
