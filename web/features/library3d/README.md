# The 3D library: read this before adding a scene

Every scene is one place and one unbroken shot: one canvas, one building, one entrance door, one lobby.
A new scene continues from where the last one leaves the reader. It never adds a new room, door, route or canvas.

## The journey so far

| Scene | What happens | Where |
|---|---|---|
| 1 | Outside at golden hour, with the login card | `scenes/ExteriorScene/` |
| 2 | After login: the card is filled in, stamped and comes to the reader (`components/auth/card/`), then walk up, the doors open, walk in | `AnimationController/`, `CameraController/CameraController.ts` |
| 3 | The same lobby, its cupboards are eight genre cabinets | `scenes/InteriorScene/`, `data/interior.json` |
| 4 | Choose a genre, walk to it, click a door, see its books | `GenreCabinet`, `CabinetDoors`, `doors.ts`, `SpineTitles`, `CameraController/InteriorCamera.tsx` |
| 5 | Point at a titled book and it leans out; click and it comes to the reader | `BookTargets`, `BookTag`, `books.ts`, `pull.ts`, `bookModel.ts`, `SceneManager/BookControls.tsx` |
| 6 | In the hands it opens like a hardcover, its facts printed on the first spread; its pages turn, and it goes home | `scenes/OpenBookScene/`, `SceneManager/BookDetails.tsx`, `BookActions.tsx`, `useBookContent.ts` |
| Guide | Smriti waits over a stand by the doors, comes to the reader, and goes everywhere with them | `scenes/InteriorScene/GuideStand.tsx`, `guide.ts`, `SceneManager/LibraryGuide.tsx`, `../assistant/` |
| 7 | Sit down at any of the four seats of the reading tables, put on headphones, and hear Smriti's books on a tablet | `scenes/AudiobookScene/`, `../audiobooks/` |
| Front desk | Bring a PDF to the computer on the front desk: it is bound into a book, Smriti fills in its card, and it is kept on My Shelf, on the tablets, or both | `scenes/FrontDeskScene/`, `../uploads/` |

"Read Book", or turning into the text, starts the reading: the book moves over, and Smriti's panel takes the place of the
actions (`SceneManager/ReadingPanel.tsx`). There is no other place to read: the shelf page and the reader page were removed on
27 Dec, on the user's word, and logging in ends in this hall.

The story of the hall ends here: a reader before one open door with an open book in hand (`inHands()` in `pull.ts`).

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
- Smriti has the text of four books: Meditations and Walden (Philosophy), The Art of War (History), The Prince (Business).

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
- Favourite is the API's `/kept` (`api/kept_repo.py`), by title and author, as most of these books have no row in `books`.
- While reading, the whole text is fetched and set, a little between frames (`linesOf`): where a page falls depends on everything before it.
- `goTo()` in `PageTurnController.ts` opens any page; all the leaves between go over as one.
- A cited sentence is lit on the printed page. The API's offsets are into the stored text, so places are counted in letters (`markOf`, `withMarks`),
  the one thing setting a text never changes.
- `BookDetails.tsx` keeps the bookmark (`PUT /books/{id}/progress`). `printedAt()` always leads a saved page back to the same spread.
- `PANEL` in `SceneManager/panel.ts` is the panel's width, and `inHands()` leaves that much room for it.
- Narrower than 768 px, or upright, one page fills the picture and a tap or swipe goes from page to page. The same words are in the page for a screen reader.

## The call beside the open book (`../assistant/`)

- `callMachine.ts` decides everything that happens in a call, as plain data, and is tested. `engine.ts` carries it out: microphone, socket, voice.
  React only draws (`useCall.ts`, `CallPanel.tsx`).
- The browser needs a tap before it opens a microphone or plays sound, so a call never starts by itself.
- One sphere to be seen and one microphone, ever. Putting the book back or leaving the hall ends the call, also when Next only hides the page.
- The sphere's colours are the `--sphere-*` tokens in `globals.css`. Never amber: that is the cited sentence's (spec 0001).
- `isEcho()` keeps Smriti from answering herself on loud speakers.

## The guide (`SceneManager/LibraryGuide.tsx`, `api/hall_guide.py`)

- The user decided (27 Dec): the same sphere in a clear glass ball; it waits over a futuristic stand left of the doors, then floats at the lower
  left; it talks about the library, books, authors and reading and declines the rest; "take me to Mystery" walks there and opens no
  door; a place is introduced aloud on the first visit, and in one written line after that.
- On the stand and in flight she is drawn in the hall's canvas (`GuideStand.tsx`). Then the page's own small canvas takes over at the same place and
  size, as the hall's is drawn only on demand and she never stops moving. `sight` in `guide.ts` tells her how the reader moves.
- The stand is made in the page, so it needs no bake. It is in `BLOCKS` in `hall.ts`, so every walk goes round it (`guide` in `interior.json`).
- `placeOf()` says where the reader is, and null while they walk. Her words for each place are in `api/hall_guide.py`, in three languages.
- An introduction (`tell` in `callMachine.ts`) is never spoken over the reader or in place of an answer: it waits, and only the newest is kept.
  After a refresh the browser allows no sound until the first tap, so until then it is only written.
- Reading or sitting down ends her call and hands over to the panel or the tablet; she glides to the panel's sphere.
- The cross on her globe sends her back to her stand (`wantedHere` in `LibraryBackdrop.tsx`): her call ends, and she stays away through every place until
  "Call Smriti", or a click on her there, brings her to where the reader is. Only for this visit: a new one starts with her welcome.
- From afar she flies over the cabinets (`bendOver()`), and ends nearer to the eyes than any open door.
- Nothing said in the hall is stored. The page sends the last question and answer along.

## The listening desk (scene 7, `scenes/AudiobookScene/` and `../audiobooks/`)

- The user decided (27 Dec): first person all through, no character; the book's own words in English, or translated into Hindi or
  Marathi; the listener is asked before every new page; only books that have text, and any that is imported is there by itself.
- Four seats, the same things at each in its own colours: `DESKS` in `screen.ts` has the looks and ids, `PLACES` in `desk.ts` where they are. Lamps are
  neutral white, so colours are given as they look. A seat is chosen by clicking its things; the user had the colour buttons for it removed.
- `listening` in `LibraryBackdrop.tsx`: `in` (sitting down, headphones on), `on`, `out`. The camera (`InteriorCamera`) and the headphones
  (`AudiobookScene.tsx`) each move by one number from 0 to 1, so either can turn back halfway.
- `desk.ts` has every place as plain numbers, tested. The seated eye is square before the tablet, so its lit screen is a plain rectangle in
  the picture (`screenIn()`), and `AudiobookTablet.tsx` lays real HTML exactly over it. `screen.ts` has no three.js: the login page loads it.
- Before that, the screen shows `Welcome.tsx`, real HTML too: near the desk the tablet's screen is a hole in the canvas (`clearGlass`) and the
  HTML stands behind it, so the headphones pass before it. From across the hall it is a small painted picture (`fromAfar.ts`).
- Table, chairs and lamp are the bake's. What stands on the table is made in `models.ts`, its light painted on its corners. No bake is needed.
- `narrator.ts` plays, not React. A page comes as clips (`api/narration.py`), and a clip is made by Sarvam when its address is fetched: that is
  what costs money. So the next one is fetched 12 seconds ahead and not sooner, and a new page only when the listener says so. One that was
  narrated before is free, and goes on after a countdown.
- A clip already asked for is always waited for, even after leaving: it is paid for, and only a whole one is kept.
- "Ask Smriti" is the same call as beside a book (`useCall`, with `listening`), so there is still one microphone. The book is paused, and goes on by itself after an answer.
- Card stack and player follow Kokonut UI's Card Stack and Now Playing; `Segments.tsx` has the gliding highlight of its Smooth Tab.

## The front desk and My Shelf (`scenes/FrontDeskScene/`, `../uploads/`, `ownBooks.ts`, `ownCabinet.ts`)

- The user decided (27 Dec): the book on the left of the desk, its form on the right; Smriti fills it in from the first pages, the reader corrects it
  and ticks the boxes; the form looks like the library card; My Shelf is the plain shelf that stood right of Mystery; books are brought at this desk only,
  never at a tablet; Kokonut UI's components for the computer.
- `frontDesk.ts` has every place as parts of the picture, tested. The reader stands still there, and screen, book and card are square to their
  eyes, so each is a plain rectangle and `FrontDesk.tsx` lays real HTML exactly over it. Upright, the card is a sheet of the page.
- `state.ts` is the whole way of a book as plain data, tested; `useUpload.ts` carries it out. The API keeps the draft, so it survives a refresh.
- The screen is Kokonut's File Upload and AI Loading, unchanged (`components/kokonutui/`). Its steps are what the API reports, never made up.
- My Shelf is `mine` in `interior.json`, not one of `genres`: the bake, `books.json` and the API's list of titles don't know it. `CABINETS` has all nine.
  Its frame, boards and light are Biography's baked ones (as wide and as high); the back, the inner sides and the books are made in the page.
  `RoomBooks` and the white boards in the model are the old shelf, and are no longer drawn.
- Its books are one mesh in the bake's own form, so taking out, opening and titles work as for any other. A book's cloth goes by its number.
- A reader's book may be called like one of the library's: find it by `book.own.book_id`, never by title.
- Removing a book asks for a held button (Kokonut's Hold Button). It goes back to its shelf first, and the list is asked for again after that.

## Light

All light is baked in Blender; there are no live lights. Moving or adding fixed things needs a new bake:
see `tools/library-model/README.md`. Things that move are made in the page with `bakedMaterial(... light: "vertex")`, as the doors are.

## Checks (from `web/`)

```
node --test features/library3d/CameraController/hall.test.mjs features/library3d/scenes/InteriorScene/doors.test.mjs features/library3d/scenes/InteriorScene/books.test.mjs features/library3d/scenes/InteriorScene/guide.test.mjs features/library3d/scenes/OpenBookScene/*.test.mjs features/library3d/scenes/AudiobookScene/desk.test.mjs features/library3d/scenes/FrontDeskScene/frontDesk.test.mjs features/uploads/uploads.test.mjs features/audiobooks/audiobooks.test.mjs features/assistant/assistant.test.mjs
npx eslint features
npm run build
```

The first proves that no walk comes within half a metre of anything solid that no door touches a book,
and that a book on its way out touches no door or shelf, and that no page or cover passes through another. If the build complains
about `NODE_ENV`, unset it in that shell. If every book says the records can't be reached, the API is not running, or its `WEB_ORIGIN`
(`api/.env`) is not the address and port the page is open on. The demo login is in `docs/demo-account.md`.
