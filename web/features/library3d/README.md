# The 3D library: read this before adding a scene

Every scene is one place and one unbroken shot: one canvas, one building, one entrance door, one lobby.
A new scene continues from where the last one leaves the reader. It never adds a new room, door, route or canvas.

## The journey so far

| Scene | What happens | Where |
|---|---|---|
| 1 | Outside at golden hour, with the login card | `scenes/ExteriorScene/` |
| 2 | After login: walk up, the doors open, walk in | `AnimationController/`, `CameraController/CameraController.ts` |
| 3 | The same lobby, its cupboards are eight genre cabinets | `scenes/InteriorScene/`, `data/interior.json` |
| 4 | Choose a genre, walk to it, click a door, see its books | `GenreCabinet`, `CabinetDoors`, `doors.ts`, `SpineTitles`, `CameraController/InteriorCamera.tsx` |

Scene 5 starts here: a reader before one open door, at `doorSpot()` in `CameraController/hall.ts`.

## What the user decided

- Scene 3 is scene 2's lobby, improved in place. A hall built as a new room was rejected.
- `/library` is only the address of a reader standing in the lobby. It is not a separate scene.
- No door opens by itself. Choosing a genre only walks the reader there, with every door shut.
- A click opens that one door, shuts any other, and the camera steps up so the books can be read.
- Back to Library, Esc and the genre buttons always work, also in the middle of a walk.
- High realism matters most. Judge pictures at full quality, not from draft bakes.

## Where the state lives

`SceneManager/LibraryBackdrop.tsx` holds it all: `target` (genre), `door` (open door, or null), `trip` (goes up by one to start
a walk), `arrived`. `HallControls.tsx` is the HTML over the picture. The canvas draws only on demand, so call `invalidate()` after any change.

## Books

- `data/books.json`: 40 real titles and authors for each genre. They are only printed on spines and lead nowhere yet.
- `data/spines.json`: written by the bake. For each titled spine: x, z (height), width, height, front, dark ink or not,
  in the cabinet's own coordinates. `printed()` in `SpineTitles.tsx` decides which title goes on which spine.
- All books of a cabinet are one baked mesh, so a single book can't move by itself. To lift one out, draw a separate book at its
  spine's place and hide or cover the baked one.
- One unseen box per cabinet takes the pointer (`GenreCabinet.tsx`). To find the book under the pointer, compare the hit point with `spines.json`.
- The app itself has four readable books: Meditations and Walden (Philosophy), The Art of War (History), The Prince (Business).

## Light

All light is baked in Blender; there are no live lights. Moving or adding fixed things needs a new bake:
see `tools/library-model/README.md`. Things that move are made in the page with `bakedMaterial(... light: "vertex")`, as the doors are.

## Checks (from `web/`)

```
node --test features/library3d/CameraController/hall.test.mjs features/library3d/scenes/InteriorScene/doors.test.mjs
npx eslint features/library3d
npm run build
```

The first proves that no walk comes within half a metre of anything solid and that no door touches a book. If the build complains
about `NODE_ENV`, unset it in that shell. The demo login is in `docs/demo-account.md`.
