import hall from "../../data/interior.json" with { type: "json" };

/** The glazed doors of a genre cabinet as plain numbers, in the cabinet's own coordinates: x across it,
    z out toward the reader. One pair to a bay, each leaf hinged on the bay's own post. */

const POST = hall.cabinet.post;
const PLINTH = 0.11;
/** Thickness of a leaf, and how far its pull stands out on either face. */
export const LEAF = 0.022;
export const PULL = 0.022;
/** How far a leaf turns: short of square, so the pulls of two neighbours never touch. */
const OPEN = (82 * Math.PI) / 180;
/** The hinges stand this far out, clear of the sides, the shelf edges and the books. */
export const HINGE_Z = hall.cabinet.depth / 2 + 0.015 + LEAF / 2;

/** Doors are counted from the left, one pair of leaves to a bay. side 1 hangs on the bay's left post and reaches right; -1 is its mirror. */
export type Leaf = { door: number; x: number; side: 1 | -1 };

export function doorsOf({ width, height, bays }: { width: number; height: number; bays: number }) {
  const bay = (width - 2 * POST) / bays;
  const inset = LEAF / 2 + 0.001;
  const leaves: Leaf[] = Array.from({ length: bays }, (_, i) => {
    const left = -width / 2 + POST + i * bay;
    return [{ door: i, x: left + inset, side: 1 }, { door: i, x: left + bay - inset, side: -1 }] as const;
  }).flat();
  return {
    leaves,
    /** size of one leaf, and where its foot stands over the floor */
    width: bay / 2 - inset - 0.0015,
    height: height - hall.cabinet.sign - PLINTH - 0.006,
    foot: PLINTH,
  };
}

/** The door in front of a point `x` across the cabinet. */
export const doorAt = ({ width, bays }: { width: number; bays: number }, x: number) =>
  Math.min(bays - 1, Math.max(0, Math.floor(((x + width / 2 - POST) / (width - 2 * POST)) * bays)));

/** Turn of a leaf about its hinge, `open` of the way. Leaves are the same front and back, so a right one is a left one turned round. */
export const turnOf = ({ side }: Leaf, open: number) => (side === 1 ? -open * OPEN : Math.PI + open * OPEN);

/** Where the point `along` the leaf and `out` from its middle stands when the leaf is partly open. */
export function onLeaf(leaf: Leaf, open: number, along: number, out: number) {
  const turn = turnOf(leaf, open);
  return { x: leaf.x + along * Math.cos(turn) + out * Math.sin(turn), z: HINGE_Z - along * Math.sin(turn) + out * Math.cos(turn) };
}
