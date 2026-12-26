# 0003. The author's voice, with up to three highlighted quotes per reply

**Date**: 2026-12-23
**Status**: Built, voice replaced

> **26 Dec 2026**: the owner chose one voice for every book, Smriti, who speaks *about* the
> author in the third person. That replaces AC-9 and the first person in the summary and
> modes. Everything else here stands: quotes, highlights, `reading`, and the card as context
> that is never a source of claims (`api/personas.py`).

## Summary

The right rail stops being a chat box and becomes the author speaking about their own book. The reader picks one of three modes (why I wrote this, what I meant, argue with me), the reply is written in the author's first person, and up to three quotes from the book light up on the page it speaks from. Every reply must rest on at least one real quote. When the author goes beyond what the page literally says, the reply carries a visible "reading" chip so nobody mistakes interpretation for text. This spec widens spec 0002 from one citation to up to three, and adds a persona card per book so the voice is steady and safe.

## Context

Spec 0002 settled how one sentence is found inside a page and painted. It is Accepted but not yet built: the live code in `api/answer.py` still checks `cited_sentence in excerpt["text"]`, which fails on the hard line wraps stored in Gutenberg pages, and `api/ask_service.py` returns `{page_no, source_page, text}` with no offsets. So this spec lands on top of work that is still owed, and it must not assume the matcher already exists.

The product direction has changed since 0002 was written. The reader is now treated as sitting in a library with a book that speaks. That means a reply often rests on more than one line (an argument needs its premise and its example), and 0002's limit of exactly one citation is too tight. It also means the voice must be consistent: same person, same era, same temperament, every time.

Two forces limit how free that voice can be. The core promise in `docs/core.md` is that the book never makes things up, and the Prism refusal gate (decision 15) runs before the chat model for exactly that reason. A voice that speculates about what the author felt would break the promise on camera. And the budget is fixed: answers stay under 250 characters, only the answer is spoken, and TTS is about 86% of a turn's cost, so this feature may add no extra model call per turn.

The capacity constraint stands: one developer, with the submission closing Dec 30.

## Requirements

**User stories**:

- As a reader, I want the book to answer in its author's voice, so that reading feels like sitting with the writer.
- As a reader, I want to choose whether the author explains why they wrote a passage, what they meant, or pushes back on my view, so that I can use the book three different ways.
- As a reader, I want every quote behind a reply lit on the page, so that I can see the author's own words next to what they said.
- As a reader, I want to be told when the author is interpreting rather than quoting, so that I can tell text from reading.
- As a reader returning to history, I want an old reply to light the same quotes again without paying for it again.

**Acceptance criteria**:

- **AC-1**: `/books/{id}/ask` accepts an optional `mode` of `why`, `meant` or `argue`. A missing or unknown value is treated as `meant`, and an unknown value is not an error.
- **AC-2**: A reply that is not `not_found` returns between 1 and 3 entries in `citations[]`, each with `page_no`, `text`, `start`, `end`, in the order the quotes appear in the model's reply. Located entries have `start` and `end` as character offsets into that page's raw stored text, and the slice between them is the quote.
- **AC-3**: A quote that cannot be located in any candidate page is still returned, with `page_no`, `start` and `end` null, and is shown as text in the rail. It never produces a wash. If no quote at all can be recorded, the reply is downgraded to `partial`.
- **AC-4**: Matching succeeds across hard line wraps, curly against straight quotation marks, and the dash family, and fails on a paraphrase (the rule from spec 0002, AC-4, unchanged).
- **AC-5**: The reader lights every located citation on its page. The citation the rail has selected (the first by default) is full chroma with its margin rule. The others use a quieter wash. Selecting a chip in the rail turns the book to that citation's page and makes it the selected one.
- **AC-6**: Overlapping or duplicate quotes are merged into one entry before the reply is returned, so no two returned citations overlap on the same page.
- **AC-7**: When the model marks a reply as `reading: true`, `grounding` is `partial` and the rail shows a "reading" chip beside the grounding chip. A reply with `reading: false` and located quotes is `from_book`.
- **AC-8**: `not_found` is decided by the existing Prism gate before any chat call, in every mode. A `not_found` reply returns empty `citations`, and neither the chat model nor TTS is called.
- **AC-9**: Replies are written in the first person of the author named on the book's persona card. A book with no persona card (an upload) is answered in a neutral first person voice of "the book", with the same grounding rules.
- **AC-10**: The persona card contributes tone and era only. It is never a source of claims. Every claim in a reply must be supportable by the supplied excerpts, or be flagged `reading`.
- **AC-11**: A turn stores its `mode` and its resolved `citations`, so history and the later spaced re ask re render the same highlights with no re match and no model call.
- **AC-12**: Only the `answer` text is sent to text to speech, never a quote and never the persona card text. The answer stays at or under 250 characters.
- **AC-13**: The whole feature adds no extra model call. Mode, persona and quotes are carried by the single existing chat call.

## Options considered

### Option 1: One chat call, persona in the system prompt, quotes as a JSON list

Extend the existing JSON schema so one reply carries `answer`, `quotes` (1 to 3), `reading` and `turn_back`. The persona card and mode instruction sit in the stable system prefix. The server resolves each quote to offsets with the spec 0002 matcher.

**Pros**:

- No added cost per turn. The stable prefix keeps the cached input rate.
- One place owns the contract, and the matcher stays in Python beside the tests.
- Reuses the refusal gate, TTS cache and history unchanged.

**Cons**:

- The quality of three quotes depends on the model following the format.
- Mode and persona share one prompt, so a long persona card would eat the cached prefix budget.

### Option 2: A second call to pick highlight spans

Answer first, then a cheap second call selects spans to light.

**Pros**:

- Each call has one job, so the answer prose is cleaner.

**Cons**:

- Adds a call and latency to every turn, against a voice flow with a six second target.
- The spans are chosen after the answer is written, so they can drift from what the answer actually used. That is the failure spec 0002 rejected in its Option 3.

### Option 3: Section highlights (whole paragraphs)

Light a paragraph instead of exact sentences when the mode is `why`.

**Pros**:

- Fits "why I wrote this" better, since intent often spans a paragraph.
- No matching problem.

**Cons**:

- Needs a second wash style and a second contract.
- The product claim is "this exact sentence". A paragraph wash weakens it.

## Decision

**Chosen option**: Option 1: One chat call, persona in the system prompt, quotes as a JSON list

The author speaks through a single chat call that returns the answer, up to three verbatim quotes and a `reading` flag. The server resolves each quote to offsets, stores them on the turn, and the reader lights them. Section washes are deferred.

**Implementation skills**: `chat` (`.agents/skills/chat/`) · `web-design-guidelines` (`~/.claude/skills/web-design-guidelines/`)

## Rationale

The decisive force is cost and latency. A voice product with a six second target and TTS at 86% of a turn's cost cannot afford a second model call to decorate the first. Carrying mode, persona and quotes in one JSON reply costs a few more output tokens, which is immaterial against TTS.

Honesty is the second force. Asking the model to flag its own interpretation with `reading`, and tying that flag to the existing `partial` grounding, reuses the grounding chip the reader already understands, instead of inventing a new trust concept. Requiring at least one real quote on every reply keeps the claim "the book never makes things up" true even when the voice is creative about phrasing.

The persona card is deliberately small and curated rather than drawn from the model's memory of the author. A model asked to speak as a famous author will add biography that is not in the supplied pages, and that is the exact failure the refusal gate exists to prevent. A card of about 600 characters (era, temperament, three recurring themes, how they address the reader) steers tone without becoming a second source of facts.

Spec 0002's rule that the matcher fails on a paraphrase is kept untouched, because three quotes multiply the cost of a loose match. The only part of 0002 this spec changes is its limit of one citation and its four citation columns on `turns`, which become one JSON column.

## Feature design

**Persona cards**:

A new module `api/personas.py` holds a dictionary keyed by book title, matching the keys already used in `web/components/shelf/bookMeta.ts`. Each card has `name`, `era`, `voice` (two or three tone rules) and `themes` (three short items), capped at 600 characters rendered. A title with no card gets the neutral card: speak as "the book", first person plural avoided, no biography. Cards for the four seeded books (Meditations, The Art of War, Walden, The Prince) ship with this feature.

**Data model sketch**:

Two columns on `turns`, replacing the four `citation_*` columns proposed in spec 0002 (which have not been built).

| Column | Type | Null | Meaning |
|---|---|---|---|
| `mode` | TEXT | yes | `why`, `meant` or `argue`. Null on turns from before this feature. |
| `citations` | TEXT (JSON) | yes | Array of 0 to 3 objects `{page_no, text, start, end}`. Null on turns from before this feature. |

`turns.page_no` keeps meaning the page the reader was on when they asked. The first located citation's page continues to be written to it only where the existing code already does so; it is not relied on for replay.

**State transitions**: a reply ends in one of four terminal states, decided inside the request and never changed after.

```
refused       Prism gate says no            grounding not_found, citations []
grounded      >=1 quote located, no reading grounding from_book
interpreted   >=1 quote located, reading    grounding partial, reading chip
unanchored    no quote could be located     grounding partial, quotes shown as text
```

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/books/{id}/ask` | POST | `text` or `audio` (req), `lang` (req), `at_page` (req), `selected_text` (opt), `mode` (opt) | `turn_id`, `grounding`, `reading` (bool), `answer`, `citations[]` (0 to 3, each `page_no`, `text`, `start`, `end`), `turn_back`, `audio_url` | bearer | 403, 402, 404 unknown book, 422 |
| `/books/{id}/history` | GET | `type`, `q` | existing fields plus `mode`, `citations[]`, `reading` | bearer | 403 |

The model contract replaces `cited_sentence` with:

```json
{"answer": "<first person reply in the reader's language, under 250 characters>",
 "quotes": ["<verbatim sentence from the excerpts, in English>", "..."],
 "reading": false,
 "turn_back": "<one question in the reader's language>"}
```

`quotes` holds 1 to 3 items. The prompt states that quotes are copied character for character and never translated, that `reading` is true whenever the answer says anything the excerpts do not literally state, and gives the mode instruction.

Mode instructions (one line each, in the stable prefix as three fixed variants):

- `why`: "Explain, as the author, why you wrote what is on these pages. Stay with what the pages show you were working on."
- `meant`: "Explain, as the author, what you meant by the passage the reader is on."
- `argue`: "Politely disagree with, or test, the reader's view using your own words from the pages. Never invent an objection the pages do not support."

**Value sourcing**:

| Action | Value produced or displayed | Source |
|---|---|---|
| ask | `mode` | request body `mode`; `meant` when missing or unknown |
| ask | persona text | `api/personas.py` entry for `book.title`; the neutral card when none |
| ask | `answer` | `answer` field of the model JSON, capped at 250 characters by `truncate_at_sentence` |
| ask | `quotes` | `quotes` field of the model JSON; first 3 kept |
| ask | `citations[i].page_no`, `start`, `end` | the tolerant matcher (spec 0002) run against each candidate page, `at_page` first when `selected_text` was sent, then `retrieve_top_k` order |
| ask | `reading` | `reading` field of the model JSON; false when absent |
| ask | `grounding` | `not_found` from the Prism gate; otherwise `partial` if `reading` or no quote located, else `from_book` |
| reader | which citation is selected | rail state, default index 0; set by chip click |
| reader | selected wash colour | `--citation` and `--citation-rule` from spec 0001 |
| reader | quiet wash colour | `--citation` at reduced opacity, decided in build against the contrast check owed by spec 0001 |
| history replay | highlights | `turns.citations`, never re matched |

**Key invariants**:

- `citations` has 0 entries only when `grounding` is `not_found` or the parse failure path ran.
- For every located entry, `page_no`, `start`, `end` are all set and `pages.text[start:end]` is non empty. For an unlocated entry all three are null.
- No two located entries overlap on the same page.
- Only pages that were in the model's context, and only pages of the requested book, are searched.
- The Prism gate runs before any chat call in every mode, and the `not_found` path never calls chat or TTS.
- Only `answer` reaches text to speech.
- The persona card is never returned to the client and never spoken.

**Reader behaviour**:

`SelectionLayer` takes `highlights: { start: number; end: number; active: boolean }[]` for its page instead of one `highlightText` string, and renders each as a `<mark>`, slicing the text between them. A user selection still replaces all citation marks on that page (spec 0002, AC-8). `PageCanvas` passes each page only the citations whose `page_no` matches. `ConversationRail` renders one chip per citation (`p. 47`), the "reading" chip when `reading` is true, and the three mode chips above the mic, defaulting to `meant`.

**Security model**:

No new surface. `/ask` and `/history` already require a verified Clerk user and are user scoped. The persona card is server side only. Quotes and offsets describe text the caller can already read through `/books/{id}/pages`.

**Configuration required**:

None.

**Critical test scenarios**:

- Three quotes, two pages: a reply returns three located citations, the book turns to the first, and all three are lit, verifies **AC-2**, **AC-5**.
- Wrapped quote: a quote spanning a hard newline matches with correct offsets, verifies **AC-4**.
- Paraphrased quote: one of three quotes is a paraphrase, so it returns null offsets and shows as text while the other two light, verifies **AC-3**.
- Overlap: two quotes that overlap are merged into one entry, verifies **AC-6**.
- Reading flag: a reply with `reading: true` returns `partial` and the chip shows, verifies **AC-7**.
- Refusal in every mode: an out of book question in `why`, `meant` and `argue` returns empty citations with no chat or TTS row in `usage_log`, verifies **AC-8**.
- Mode default: omitted and unknown `mode` values behave as `meant` and do not error, verifies **AC-1**.
- Neutral voice: an upload with no persona card is answered as "the book", verifies **AC-9**.
- Persona leak: a persona card containing a fact absent from the pages must not appear as a claim in a graded reply, checked by a test using a stubbed model, verifies **AC-10**.
- Replay: reopening a stored turn lights the same citations with no chat call in `usage_log`, verifies **AC-11**.
- TTS scope: the text synthesised for a turn equals `answer`, and contains no quote, verifies **AC-12**.
- Call count: one chat call per non refused turn, verifies **AC-13**.

## Build plan

No `AGENTS.md` or scope header records an approach, so this follows the repo's own phase style: one thin end to end thread first (one quote, one mode, shown on the page), then thicken to three quotes and the modes. The matcher is first because spec 0002 never built it.

1. Add `mode` and `citations` columns to `turns` in `api/db.py`, and read them in `api/turns_repo.py` `list_turns`, satisfies **AC-11**
2. Add the tolerant `quote_pattern` matcher and sentence trimming to `api/textutil.py` as specified in 0002, with tests on real wrapped, curly quoted page text, satisfies **AC-4**
3. Add `api/personas.py` with cards for the four seeded books and the neutral card, satisfies **AC-9**, **AC-10**
4. Change the chat schema and prompt in `api/answer.py` to `answer`, `quotes`, `reading`, `turn_back`, with the three mode lines in the stable prefix and one retry unchanged, satisfies **AC-1**, **AC-13**
5. Resolve each quote in `api/ask_service.py`, merge overlaps, cap at 3, derive grounding, persist `mode` and `citations`, satisfies **AC-2**, **AC-3**, **AC-6**, **AC-7**, **AC-8**
6. Accept `mode` in `api/routes/ask.py` with the default rule, satisfies **AC-1**
7. Keep TTS on `answer` only and add a test that asserts it, satisfies **AC-12**
8. Update `web/components/answer/AnswerCard.tsx` and `ConversationRail.tsx` for the `citations[]` array, chips, the reading chip and the three mode chips, satisfies **AC-5**, **AC-7**
9. Change `SelectionLayer.tsx` and `PageCanvas.tsx` to render multiple marks per page, selected and quiet, and turn to the selected citation's page, satisfies **AC-5**
10. Re render stored `citations` from `/history` in `HistoryRail.tsx` with no re match, satisfies **AC-11**

## Consequences

**Positive**:

- The right rail finally feels like the author, which is the product's distinctive claim, without a new model call.
- Three quotes let the reader see an argument's premise and example together.
- Honesty is visible rather than promised: unanchored and interpreted replies are labelled.
- History and the spaced re ask replay everything for free.

**Negative / tradeoffs**:

- The feature depends on the model following a richer format. A prompt edit can quietly remove highlights, as 0002 warned, now for up to three of them.
- The persona cards are hand written and cover four books. An upload sounds generic.
- Interpretation depends on the model setting `reading` honestly. It is a self report, not a check.
- A reply that sets `reading: true` becomes `partial`, so some good answers will look less certain than before.
- Spec 0002's four columns are dropped for one JSON column, so its Data model sketch no longer matches what will be built.

**Neutral**:

- Output tokens rise slightly. Chat remains about two percent of a turn's cost.
- Section (paragraph) washes are not built. The `why` mode uses sentence quotes only.

## Follow-up

- [ ] Amend spec 0002's status line to point here. Its limit of one citation (AC-1, AC-2) and its four `citation_*` columns are superseded by this spec. Its matcher, AC-3, AC-4 and AC-9 stand.
- [ ] Open decision for a separate spec (0004): the idea map (plan items M1 and M2). Three ways to derive the nodes. (a) Embedding clustering of memory facts and questions, no model call but weak labels. (b) Have this same chat call return a short `idea` label (under 40 characters) per turn, which costs nothing extra and gives readable node names, but only exists for turns asked after it ships. (c) Let the reader tag. The recommended starting point is (b), with edges drawn between turns that share a cited page, and clustering added later if the map is too sparse. It needs its own conversation before it is built.
- [ ] Measure the real quote match rate across three quotes on live output from *Meditations*. If it is under about seventy percent, reduce to one quote before the demo.
- [ ] Run the contrast check for the quiet wash over `--paper`, alongside the check spec 0001 already owes for `--citation`.
- [ ] Write the four persona cards with the engineer, since tone is a product choice, not a code detail.
- [x] Reading progress saving (page last read) was lost when `web/app/read/[bookId]/page.tsx` was replaced by `ReaderShell`. Re added in `web/components/reader/ReaderShell.tsx` on 2026-12-23, because the shelf bookmark now depends on `PUT /books/{id}/progress`.
