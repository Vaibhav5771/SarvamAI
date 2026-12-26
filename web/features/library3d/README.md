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
| 5 | Point at a titled book and it leans out; click and it comes to the reader | `BookTargets`, `BookTag`, `books.ts`, `pull.ts`, `bookModel.ts`, `SceneManager/BookControls.tsx` |
| 6 | In the hands it opens like a hardcover, its facts printed on the first spread; its pages turn, and it goes home | `scenes/OpenBookScene/`, `SceneManager/BookDetails.tsx`, `BookActions.tsx`, `useBookContent.ts` |

The story ends here: a reader before one open door with an open book in hand (`inHands()` in `pull.ts`).

## What the user decided

- Scene 3 is scene 2's lobby, improved in place. A hall built as a new room was rejected.
- `/library` is only the address of a reader standing in the lobby. It is not a separate scene.
- No door opens by itself. Choosing a genre only walks the reader there, with every door shut.
- A click opens that one door, shuts any other, and the camera steps up so the books can be read.
- Back to Library, Esc and the genre buttons always work, also in the middle of a walk. With a book in hand, the first Esc puts it back.
- A book opens as a real one: no popup, no panel over it. What is known about it is printed on its pages, and what isn't known is left off, never made up.
- High realism matters most. Judge pictures at full quality, not from draft bakes.

## Where the state lives

`SceneManager/LibraryBackdrop.tsx` holds it all: `target` (genre), `door` (open door, or null), `trip` (goes up by one to start
a walk), `arrived`, `settled` (standing still before a door), `pointed` and `book` (the book pointed at, and the one in hand). `HallControls.tsx` is the HTML over the picture. The canvas draws only on demand, so call `invalidate()` after any change.

## Books

- `data/books.json`: 40 real titles and authors for each genre. A title that the API has too (matched by name) can be read; the others have no text.
- `data/spines.json`: written by the bake. For each titled spine: x, z (height), width, height, front, dark ink or not,
  in the cabinet's own coordinates. `booksOf()` in `books.ts` decides which title goes on which spine; a book's id is its place in that list.
- Only titled books can be taken out. The others are dressing: there is no title or author for them.
- All books of a cabinet are one baked mesh. `BakedRow` in `bookModel.ts` leaves one book out of it, and `OpenBookScene` draws a real
  book in the same place with the same baked light. One book moves at a time; the next waits until the last is home.
- `pull.ts` holds every place a book can be, as plain numbers. All zero is the shelf, so a book always goes home exactly.
- One unseen box per cabinet takes the pointer (`GenreCabinet.tsx`). `BookTargets.tsx` lets the titled books behind the open door answer first.
- A door waits to shut until the book that came out of it is back.
- The app itself has four readable books: Meditations and Walden (Philosophy), The Art of War (History), The Prince (Business).

## The open book

- `leaf.ts` is the shape of every page and of the cover's swing as plain numbers, and `pageBlock.ts` bends the paper to it each frame.
  A turning leaf's slope always stays between the two stacks' own, which is why it can't pass through them. `leaf.test.mjs` holds that.
- `PageTurnController.ts` (GSAP) opens, turns, drags and shuts, one movement at a time. `BookInHand.ts` moves the whole book. Neither knows React.
- `bookPages.ts` decides what is on each page (the first is a right-hand one), `typeset.ts` breaks the lines, `BookInformationSpread.ts`
  prints them on a canvas, and `press.ts` keeps the ten latest sheets.
- Text comes from `GET /books/{id}/pages`, eight stored pages at a time. A printed page carries the stored numbers, as the reader and its answers do.
- The summary and the date come from Sarvam's model, asked each time a book is opened (`POST /notes`, `api/book_note.py`). The user decided
  they are never stored, so any title works without data entry. The page says "Summary by Sarvam AI". What the model isn't sure of is left off.
- The note arrives after the book is open, so "About This Book" is always exactly one page: the pages after it never move.
- My Shelf and Favourite are the API's `/kept` (`api/kept_repo.py`), by title and author, as most of these books have no row in `books`.
- Narrower than 768 px, or upright, one page fills the picture and a tap or swipe goes from page to page. The same words are in the page for a screen reader.

## Light

All light is baked in Blender; there are no live lights. Moving or adding fixed things needs a new bake:
see `tools/library-model/README.md`. Things that move are made in the page with `bakedMaterial(... light: "vertex")`, as the doors are.

## Checks (from `web/`)

```
node --test features/library3d/CameraController/hall.test.mjs features/library3d/scenes/InteriorScene/doors.test.mjs features/library3d/scenes/InteriorScene/books.test.mjs features/library3d/scenes/OpenBookScene/*.test.mjs
npx eslint features/library3d
npm run build
```

The first proves that no walk comes within half a metre of anything solid that no door touches a book,
and that a book on its way out touches no door or shelf, and that no page or cover passes through another. If the build complains
about `NODE_ENV`, unset it in that shell. If every book says the records can't be reached, the API is not running, or its `WEB_ORIGIN`
(`api/.env`) is not the address and port the page is open on. The demo login is in `docs/demo-account.md`.
