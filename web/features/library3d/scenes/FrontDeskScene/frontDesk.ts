import { EYE_HEIGHT, lens } from "../../CameraController/hall.ts";
import hall from "../../data/interior.json" with { type: "json" };

/** The front desk, where a reader brings a book of their own: a computer in the middle, the book on the left and its card on the
    right. All of it is turned squarely to the standing reader, so each thing is a plain rectangle in the picture, and the
    page can lay real controls over the screen and the card. Plain numbers, tested. */

export const DESK_TOP = 1.55;
/** The reader's eyes before the desk; the way they look is down on it a little. */
export const STANDS = { x: (hall.desk.x[0] + hall.desk.x[1]) / 2, y: EYE_HEIGHT, z: hall.desk.z[1] + 0.53, tilt: -0.2 };

export const CARD = 0.63; // its width, as a part of its height
/** The computer's screen: wide, or nearly square where the picture is upright. */
const shapeOf = (aspect: number) => (aspect < 1 ? 1.25 : 1.6);
const COVER = { height: 0.31, width: 0.21 };
const NEAR = 0.73; // metres before the eyes: the book and the card
const FAR = 1.05; // and the computer behind them

/** Something square to the reader: its middle and size in the picture (parts of it, from the top left), and how far away it is. */
export type Panel = { x: number; y: number; width: number; height: number; away: number };
export type Layout = { screen: Panel; book: Panel; /** null on an upright screen, where the card is a sheet of the page */ card: Panel | null };

/** How much of the hall is seen, top to bottom, `away` metres before the eyes. */
export const seen = (away: number, aspect: number) => 2 * away * Math.tan((lens(aspect) * Math.PI) / 360);

export function layoutOf(aspect: number, filling = false): Layout {
  const tall = (metres: number, away: number) => metres / seen(away, aspect);
  const part = (height: number, shape: number) => ({ height, width: (height * shape) / aspect });
  if (aspect < 1) {
    const width = 0.86;
    // With the card over the lower part of the page, the book comes up before the computer.
    const book = part(tall(filling ? 0.2 : 0.27, NEAR), COVER.width / COVER.height);
    return { screen: { x: 0.5, y: 0.31, width, height: (width * aspect) / shapeOf(aspect), away: FAR }, book: { x: filling ? 0.68 : 0.5, y: filling ? 0.17 : 0.63, ...book, away: NEAR }, card: null };
  }
  const height = Math.min(0.77, (0.34 * aspect) / CARD);
  const card = part(height, CARD);
  const book = part(tall(COVER.height, NEAR), COVER.width / COVER.height);
  const right = 1 - 0.035 - card.width / 2;
  const left = 0.05 + book.width * 0.9;
  const from = left + 0.84 * book.width; // open, the book is wider
  const free = right - card.width / 2 - from;
  const screen = part(Math.min(tall(0.48, FAR), (0.93 * free * aspect) / shapeOf(aspect)), shapeOf(aspect));
  return {
    card: { x: right, y: 0.515, ...card, away: NEAR },
    book: { x: left, y: 0.47, ...book, away: NEAR },
    // in the middle of what the two leave free
    screen: { x: from + free / 2, y: 0.47, ...screen, away: FAR },
  };
}

/** How far to the right the card comes in from, in metres; the page moves its own part of it along. */
export const CARD_FROM = 1.1;
export const CARD_COMES = 0.75; // seconds

/** The same in the hall: the middle of the panel and its size in metres. */
export function placed({ x, y, width, height, away }: Panel, aspect: number) {
  const all = seen(away, aspect);
  const [right, up] = [(x - 0.5) * all * aspect, (0.5 - y) * all];
  const [s, c] = [Math.sin(STANDS.tilt), Math.cos(STANDS.tilt)];
  return { at: [STANDS.x + right, STANDS.y + up * c + away * s, STANDS.z + up * s - away * c] as [number, number, number], width: width * all * aspect, height: height * all };
}

/** And in the page, in pixels. */
export const boxOf = ({ x, y, width, height }: Panel, W: number, H: number) => ({ left: (x - width / 2) * W, top: (y - height / 2) * H, width: width * W, height: height * H });
