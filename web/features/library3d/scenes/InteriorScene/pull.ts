import { Euler, MathUtils, Quaternion, Vector3 } from "three";

import binding from "../../data/binding.json" with { type: "json" };
import hall from "../../data/interior.json" with { type: "json" };
import type { Book } from "./books";

/** How a book moves, as plain numbers in the cabinet's own coordinates. A book's own origin is the foot of its spine. */

/** Where a book is on its way from the shelf to the reader. All zero is exactly where the bake stood it. */
export type Pull = {
  /** metres drawn straight out of the row */
  out: number;
  /** how far it has turned toward the reader's eyes, 0..1 */
  turn: number;
  /** the way from the row to the reader's hands, 0..1 */
  held: number;
  /** from showing its cover to lying open before them, 0..1 */
  open?: number;
  /** on a narrow screen one page fills the picture: -1 the left one, 1 the right */
  focus?: number;
  /** metres held further from the eyes */
  back?: number;
  /** from the middle of the picture to beside the panel on its right, 0..1 */
  aside?: number;
};
export type Pose = { position: Vector3; quaternion: Quaternion };

const PEEK = 0.09;
const YAW = 0.6; // of the angle to the reader's eyes, while it is only peeking
const TIP = 0.25;
const MAX_TIP = 0.09;
const ASIDE = 0.04;
const CLEAR = 0.045; // metres between a drawn book and the cabinet's front

/** The three places a book rests. */
export const onShelf = (): Pull => ({ out: 0, turn: 0, held: 0 });
export const peeking = (): Pull => ({ out: PEEK, turn: 1, held: 0 });
/** Out past the shelves, so it can move sideways without touching its neighbours. */
export const drawn = ({ d, front }: Book): Pull => ({ out: d + hall.cabinet.depth / 2 - front + CLEAR, turn: 1, held: 0 });

/** The middle of a book as seen from its origin. */
const middle = ({ h, d }: Book, q: Quaternion) => new Vector3(0, h / 2, -d / 2).applyQuaternion(q);

/** Where the book is, part of the way. `eye` is the reader's, `hands` the places it is brought to. */
export function poseAt(book: Book, { out, turn, held, open = 0, focus = 0, back = 0, aside = 0 }: Pull, eye: Vector3, hands: Hands | null): Pose {
  const { x, y, h, d, front } = book;
  const away = Math.max(0.3, eye.z - front);
  // Drawn further it faces the reader fully, and once free of the row it moves in from the open door beside it.
  const facing = MathUtils.lerp(YAW, 1, MathUtils.clamp((out - PEEK) / d, 0, 1));
  const yaw = Math.atan((eye.x - x) / away) * facing * turn;
  const tip = MathUtils.clamp(Math.atan((y + h / 2 - eye.y) / away) * TIP, -MAX_TIP, MAX_TIP) * turn;
  const quaternion = new Quaternion().setFromEuler(new Euler(tip, yaw, 0, "YXZ"));
  // It turns where it leaves the row, and never sinks into its shelf.
  const pivot = Math.min(out, d);
  const inward = MathUtils.clamp(eye.x - x, -ASIDE, ASIDE) * MathUtils.smoothstep(out, d + 0.05, d + 0.15);
  const position = new Vector3(x + Math.sin(yaw) * pivot + inward, y + Math.max(0, -Math.sin(tip) * d), front + out - pivot * (1 - Math.cos(yaw)));
  if (!held || !hands) return { position, quaternion };
  const lying = hands.open(focus, aside);
  const goal = { position: hands.shut.position.clone().lerp(lying.position, open), quaternion: hands.shut.quaternion.clone().slerp(lying.quaternion, open) };
  goal.position.addScaledVector(hands.ahead, back);
  const at = position.add(middle(book, quaternion)).lerp(goal.position, held);
  quaternion.slerp(goal.quaternion, MathUtils.smoothstep(held, 0, 1));
  return { position: at.sub(middle(book, quaternion)), quaternion };
}

/** Before the reader: shut, with its cover to them, and lying open. `position` is the middle of the book. */
export type Hands = { /** the way the reader looks */ ahead: Vector3; shut: Pose; open: (focus: number, aside: number) => Pose };

/** Too narrow for two pages side by side, so one is read at a time. */
export const isSingle = (width: number, height: number) => width < 768 || width < height;
/** From the gutter to the edge of a page. */
export const pageWidth = ({ d }: Book) => d - binding.gutter - 0.004;

const SHOW = 1.2; // radians between the spine's face and the reader's: the cover, and a little of the spine
const LEAN = 0.1;
const TILT = -0.12; // an open book is held with its head a little further away

/** `panel` is how many pixels of the picture's right side are covered while reading. */
export function inHands(book: Book, eye: Pose, fov: number, width: number, height: number, panel = 0): Hands {
  const { w, h, d } = book;
  const single = isSingle(width, height);
  const tan = Math.tan(MathUtils.degToRad(fov / 2));
  const wide = tan * (width / height);
  const page = pageWidth(book);
  const turned = (x: number, y: number) => eye.quaternion.clone().multiply(new Quaternion().setFromEuler(new Euler(x, 0, 0))).multiply(new Quaternion().setFromEuler(new Euler(0, y, 0)));
  const place = (right: number, up: number, away: number) => new Vector3(right, up * tan * away, -away).applyQuaternion(eye.quaternion).add(eye.position);

  const across = d * Math.sin(SHOW) + w * Math.cos(SHOW);
  const near = Math.max(h / (0.62 * 2 * tan), across / (0.7 * 2 * wide)) + d / 4;
  const shut = { position: place(0, 0.05, near), quaternion: turned(LEAN, -SHOW) };

  const covered = panel / width;
  const awayFor = (share: number) => (single ? Math.max(h / (0.66 * 2 * tan), page / (0.92 * 2 * wide)) : Math.max(h / (0.73 * 2 * tan), page / (share * 2 * wide)));
  const quaternion = turned(TILT, -Math.PI / 2);
  const gutter = new Vector3(w / 2 - binding.board, h / 2, -binding.gutter).applyQuaternion(quaternion);
  const open = (focus: number, aside: number) => {
    const away = MathUtils.lerp(awayFor(0.32), awayFor(Math.min(0.32, 0.43 * (1 - covered))), aside);
    return { position: place((-focus * page) / 2 - covered * wide * away * aside, single ? 0.14 : 0.03, away).sub(gutter).add(middle(book, quaternion)), quaternion: quaternion.clone() };
  };
  return { ahead: new Vector3(0, 0, -1).applyQuaternion(eye.quaternion), shut, open };
}
