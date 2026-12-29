// node --test features/library3d/scenes/InteriorScene/books.test.mjs      (from web/)
import assert from "node:assert/strict";
import test from "node:test";
import { MathUtils, Quaternion, Vector3 } from "three";

import { doorSpot, EYE_HEIGHT, lens, READING_TILT } from "../../CameraController/hall.ts";
import hall from "../../data/interior.json" with { type: "json" };
import { CABINETS, MINE } from "../../data/cabinets.ts";
import { bookAt, booksOf } from "./books.ts";
import { doorAt, doorsOf, HINGE_Z, LEAF, onLeaf, PULL } from "./doors.ts";
import { shelved } from "./ownBooks.ts";
import binding from "../../data/binding.json" with { type: "json" };
import { drawn, inHands, isSingle, onShelf, pageWidth, peeking, poseAt } from "./pull.ts";

const SCREENS = [[390, 844], [768, 1024], [1024, 768], [1600, 900], [2560, 1080]];
const FRONT = hall.cabinet.depth / 2;
// thin and thick ones, more than two shelves of them
const OWN = Array.from({ length: 20 }, (_, i) => ({ book_id: i, title: `A Book of My Own, Number ${i}`, author: "Somebody", genre: hall.genres[i % 8].id, about: "", n_pages: 1 + i * 40 }));
const listOf = (genre) => (genre === MINE ? shelved(OWN) : booksOf(genre));
const CASES = CABINETS.flatMap((genre) => listOf(genre).map((book) => ({ genre, book, door: doorAt(genre, book.x), name: `${genre.id}: ${book.title}` })));

/** the reader before the book's door, in the cabinet's own coordinates; every cabinet faces the doors */
function eyeOf({ genre, door }, aspect) {
  const spot = doorSpot(genre, door, aspect);
  return { position: new Vector3(spot.x - genre.at[0], EYE_HEIGHT - hall.room.floor, spot.y - genre.at[1]), quaternion: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), READING_TILT) };
}
const corners = ({ w, h, d }, { position, quaternion }) =>
  [-w / 2, w / 2].flatMap((x) => [0, h].flatMap((y) => [0, -d].map((z) => new Vector3(x, y, z).applyQuaternion(quaternion).add(position))));
const steps = (n) => Array.from({ length: n + 1 }, (_, i) => i / n);

test("every titled book is found by the pointer, and is never taken for another", () => {
  for (const genre of CABINETS) {
    const list = listOf(genre);
    list.forEach((b, i) => {
      assert.equal(b.id, i);
      for (const u of [-0.49, 0, 0.49]) for (const v of [0.01, 0.5, 0.99]) assert.equal(bookAt(list, b.x + u * b.w, b.y + v * b.h), b, b.title);
      assert.ok(b.shelf >= 1 && b.shelf <= genre.shelves, `${b.title} on shelf ${b.shelf}`);
      assert.ok(b.d > 0.15 && b.d < 0.25, `${b.title} is ${b.d} deep`);
    });
    assert.equal(bookAt(list, 0, -1), null);
  }
});

test("no door opens on shelves without a title", () => {
  for (const genre of CABINETS.filter((g) => g !== MINE)) {
    const behind = Array.from({ length: genre.bays }, (_, door) => booksOf(genre).filter((b) => doorAt(genre, b.x) === door).length);
    assert.ok(Math.min(...behind) >= 1 && Math.max(...behind) - Math.min(...behind) <= 1, `${genre.id}: ${behind}`);
  }
});

test("a book on its shelf stands exactly where the bake put it, wherever the reader is", () => {
  for (const { book, name } of CASES) {
    const { position, quaternion } = poseAt(book, onShelf(), new Vector3(0.4, 1.6, 1.7), null);
    assert.deepEqual(position.toArray(), [book.x, book.y, book.front], name);
    assert.ok(quaternion.angleTo(new Quaternion()) < 1e-9, name);
  }
});

test("a book pointed at comes out a little, turns to the reader, and stays clear of its shelf and of a shut door", () => {
  for (const c of CASES) {
    const { genre, book, name } = c;
    const eye = eyeOf(c, 1.78).position;
    const { position, quaternion } = poseAt(book, peeking(), eye, null);
    const facing = (q, p) => new Vector3(0, 0, 1).applyQuaternion(q).angleTo(eye.clone().sub(p));
    const middle = new Vector3(book.x, book.y + book.h / 2, book.front);
    assert.ok(facing(quaternion, middle) < facing(new Quaternion(), middle), `${name} turns away`);
    assert.ok(quaternion.angleTo(new Quaternion()) < 0.26, `${name} turns too far`);
    const step = (genre.height - hall.cabinet.sign - 0.13) / genre.shelves;
    const above = 0.13 + (genre.shelves - book.shelf + 1) * step - 0.028;
    for (const p of corners(book, { position, quaternion })) {
      assert.ok(p.y > book.y - 1e-6, `${name} sinks`);
      assert.ok(p.y < above, `${name} hits the shelf above by ${p.y - above}`);
      assert.ok(p.z < HINGE_Z - LEAF / 2 - PULL, `${name} touches the door`);
    }
  }
});

test("on its way to the reader a book touches neither its neighbours nor the open doors", () => {
  for (const [w, h] of SCREENS)
    for (const c of CASES) {
      const { genre, book, door, name } = c;
      const { leaves, width } = doorsOf(genre);
      const eye = eyeOf(c, w / h);
      const hands = inHands(book, eye, lens(w / h), w, h);
      const end = drawn(book);
      const focus = isSingle(w, h) ? -1 : 0;
      const way = [...steps(12).map((t) => ({ out: end.out * t, turn: Math.min(1, t * 2), held: 0 })), ...steps(24).map((held) => ({ ...end, held })), ...steps(12).map((open) => ({ ...end, held: 1, open, focus, back: 0.13 * Math.sin(Math.PI * open) }))];
      for (const pull of way)
        for (const p of corners(book, poseAt(book, pull, eye.position, hands))) {
          if (pull.held) assert.ok(p.z > FRONT, `${name} at ${pull.held}: back in the row`);
          if (p.z < HINGE_Z) continue;
          for (const leaf of leaves.filter((l) => l.door === door)) {
            const along = (p.z - HINGE_Z) / Math.sin((82 * Math.PI) / 180);
            if (along > width) continue;
            const near = along > width - 0.03 ? PULL + LEAF / 2 : LEAF / 2;
            const at = onLeaf(leaf, 1, along, 0).x + leaf.side * near;
            assert.ok((p.x - at) * leaf.side > 0, `${name} meets door ${door} at ${JSON.stringify(pull)} by ${((p.x - at) * leaf.side).toFixed(3)} (${w}x${h})`);
          }
        }
    }
});

/** where points of the book are in the picture, -1 to 1 both ways, and how far from the eye */
function onScreen(points, pose, eye, w, h) {
  const tan = Math.tan(MathUtils.degToRad(lens(w / h) / 2));
  return points.map((v) => {
    const q = v.clone().applyQuaternion(pose.quaternion).add(pose.position).sub(eye.position).applyQuaternion(eye.quaternion.clone().invert());
    return { x: q.x / (-q.z * tan * (w / h)), y: q.y / (-q.z * tan), away: -q.z };
  });
}

test("before it opens the whole book is in view, its cover to the reader", () => {
  for (const [w, h] of SCREENS)
    for (const c of CASES) {
      const { book, name } = c;
      const eye = eyeOf(c, w / h);
      const pose = poseAt(book, { ...drawn(book), held: 1 }, eye.position, inHands(book, eye, lens(w / h), w, h));
      const box = [-book.w / 2, book.w / 2].flatMap((x) => [0, book.h].flatMap((y) => [0, -book.d].map((z) => new Vector3(x, y, z))));
      for (const { x, y, away } of onScreen(box, pose, eye, w, h)) assert.ok(away > 0.15 && Math.abs(x) < 0.95 && Math.abs(y) < 0.88, `${name}: ${x}, ${y}, ${away} (${w}x${h})`);
      assert.ok(new Vector3(1, 0, 0).applyQuaternion(pose.quaternion).angleTo(eye.position.clone().sub(pose.position)) < 0.7, `${name} hides its cover`);
    }
});

test("lying open, every page to be read is in view, clear of the header, the controls and the actions beside it", () => {
  for (const [w, h] of SCREENS)
    for (const c of CASES) {
      const { book, name } = c;
      const eye = eyeOf(c, w / h);
      const hands = inHands(book, eye, lens(w / h), w, h);
      const [x, gutter, page] = [book.w / 2 - binding.board, -binding.gutter, pageWidth(book)];
      const single = isSingle(w, h);
      for (const [focus, sides] of single ? [[-1, [1]], [1, [-1]]] : [[0, [-1, 1]]]) {
        const pose = poseAt(book, { ...drawn(book), held: 1, open: 1, focus }, eye.position, hands);
        const points = [0, ...sides].flatMap((side) => [0, book.h].map((y) => new Vector3(x, y, gutter + side * page)));
        for (const p of onScreen(points, pose, eye, w, h)) assert.ok(Math.abs(p.x) < (single ? 1 : 0.76) && p.y > (single ? -0.62 : -0.8) && p.y < 0.88, `${name}: ${p.x}, ${p.y} (${w}x${h})`);
      }
    }
});
