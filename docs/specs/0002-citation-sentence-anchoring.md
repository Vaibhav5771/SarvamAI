# 0002. Anchor a citation to one sentence inside a page

**Date**: 2026-12-23
**Status**: Accepted (one citation limit and the four `citation_*` columns amended by [0003](0003-author-voice-and-multi-span-highlights.md))

## Summary

The product lights up the exact sentence an answer came from. Nothing in the database can say which sentence, because pages, chunks and vectors are all keyed by book and page number, and a page holds roughly nine sentences. This decision closes that gap: the chat model returns its supporting sentence word for word, the server locates that sentence inside the raw page text and returns exact character offsets, and the reader paints the amber wash from those offsets. When the sentence cannot be located, the answer still appears and the quote is shown as text instead, so nothing on screen is ever wrong.

## Context

> ⚠️ Premise note: `docs/core.md` states under Chunking that because a retrieved chunk is a page, `ai-citations` can light the sentence "without a second mapping step". That is not true. Knowing the page does not identify the sentence inside it, so a second mapping step is exactly what is missing, and this spec is it. A second, smaller correction: the original proposal assumed the model's quote could be found with a plain substring search. It cannot, for the reason given below. Treat the Chunking paragraph in `docs/core.md` as wrong until the Follow-up item corrects it.

The whole submission rests on one visible claim: the answer is grounded in the book, and here is the sentence that grounds it. Spec 0001 spends its entire full chroma amber budget on that wash and its margin rule, and names it the money shot. Decision 10 in `docs/core.md` beats generic PDF chat tools precisely by citing a real printed page rather than a file offset.

The storage design underneath cannot support that claim at sentence precision. `pages`, `chunks` and `vectors` share the primary key `(book_id, page_no)`, which is the simplification the whole retrieval design rests on and is worth keeping: a book is about 280 pages, and a numpy dot product over 280 unit vectors is faster than any network call to a vector store. Retrieval therefore returns a page of roughly 1,500 characters. The wash covers one sentence of it.

Two forces make this urgent rather than cosmetic. P5 lands on Dec 26 and builds the ask path end to end, so the shape of the `/ask` response is frozen by what P5 writes. And `turns` is empty today, which is the last moment that adding columns to it costs nothing.

One property of the stored text decides what is implementable. `api/ingest/paginate.py` splits Gutenberg text on blank lines and strips only the ends of each paragraph, so the hard line wraps that Gutenberg puts at roughly seventy characters survive inside every page. A page holds `"...he should fear\nnever beginning to live."` A model asked to quote that sentence returns it with a space. A plain substring search therefore returns no match for any sentence longer than one wrapped line, which in *Meditations* is most of them. Any approach that depends on locating a quote must handle this, or it fails on the majority of citations while looking correct in a unit test written against single line text.

The capacity constraint is real and shapes what is worth building: one developer, about forty hours across six days, with the citation landing in P5 on day two of the build.

## Requirements

**User stories**:

- As a reader, I want to see the exact sentence an answer came from, so that I can judge whether the book really said it.
- As a reader, I want the book to turn to that sentence by itself, so that the evidence is in front of me rather than somewhere I have to find.
- As a reader, I want an answer that cannot be anchored to still tell me what it claims to rest on, so that I am never asked to trust an unsupported answer.
- As a reader returning to my history, I want a past answer to light the same sentence it lit the first time, without paying for it again.

**Acceptance criteria**:

- **AC-1**: A grounded answer returns exactly one citation entry carrying `page_no`, `text`, `start` and `end`, where `start` and `end` are character offsets into that page's raw stored text and the slice between them is the quoted sentence.
- **AC-2**: The reader sees exactly one amber wash, on the page the quote matched, and the book turns to that page when it is not the page already open.
- **AC-3**: When the quoted sentence cannot be located in any candidate page, the answer and its grounding chip still render, no wash appears anywhere, and the quote is shown as text in the answer rail instead.
- **AC-4**: Matching succeeds across the hard line wraps stored inside page text, and across curly against straight quotation marks and the dash family. It fails on anything else, so a paraphrase that is not present word for word never produces a wash.
- **AC-5**: A matched span longer than the length cap is trimmed back to its first sentence before it is returned, rather than discarded.
- **AC-6**: `grounding` of `partial` still produces a wash. `grounding` of `not_found` returns an empty citation list, and neither the chat model nor TTS is called.
- **AC-7**: A turn stores the quote and its offsets, so P8 history and P9 spaced re-ask re-render the same highlight with no second match and no model call.
- **AC-8**: A citation wash landing on a page that already carries a passage selection mark replaces that mark, so only one marked range is ever on a page.
- **AC-9**: The quoted sentence is never sent to text to speech, in any path including the fallback in AC-3.

## Options considered

### Option 1: The model quotes it, the server resolves the offsets

The chat call returns its answer and the supporting sentence word for word. The server searches the pages it gave the model, finds the sentence in the raw page text with a tolerant pattern, and returns the quote plus exact character offsets. The client only renders.

**Pros**:

- No change to the storage keys, so the one chunk per page design and the numpy retrieval stay exactly as they are.
- The fragile part, the matching, sits in Python beside the existing `api/tests/`, where it can be tested against real page text.
- Offsets are exact, so history replay is a render with no matching and no model call.
- Fails soft by construction: no match simply means no offsets.

**Cons**:

- The wash depends on the model obeying an instruction to quote word for word, so a prompt change can silently remove citations.
- Adds four nullable columns to `turns` for one feature.

### Option 2: The model quotes it, the client matches it

Same quoting prompt, but the browser does the matching against the page text it already holds, and no offsets cross the API.

**Pros**:

- No API contract change and no schema change at all.
- The page text is already in the client, so the match costs nothing extra to fetch.

**Cons**:

- The same tolerant matching still has to be written, only now in the browser, which is the hardest place in this project to test.
- History replay redoes the match on every render and silently stops working if a page's text ever changes, which re-parsing an upload can do.

### Option 3: The server picks the sentence itself

Skip the quoting prompt. After retrieval, score every sentence of the top page against the question and wash the best scoring one.

**Pros**:

- Cannot fail to produce a wash, so there is no fallback path to design.
- No dependence on the model following a format instruction.

**Cons**:

- The sentence lit is the one most similar to the question, not the one the answer used. The product claims the second thing, so this quietly makes the central claim false.
- Needs sentence level embeddings or a scoring pass that does not exist yet.

### Option 4: Sentence level chunks in the schema

Store and embed sentences alongside pages, so retrieval returns a sentence directly.

**Pros**:

- Most correct. The citation unit and the retrieval unit genuinely match, with no mapping step anywhere.
- Finer retrieval could improve answer quality as well as citation precision.

**Cons**:

- Breaks the one chunk per page design that keeps retrieval and citation the same unit, which is the simplification the storage decision rests on.
- Multiplies embedding count by roughly nine, adding cost and ingest time to every book, against a credit budget where a single PDF upload can already consume the lot.

## Decision

**Chosen option**: Option 1: The model quotes it, the server resolves the offsets

The chat model returns a JSON object holding its answer and the supporting sentence word for word. The server locates that sentence in the raw text of the pages it gave the model, using a pattern tolerant of line wraps, quotation mark style and dash style, and returns the quote with exact character offsets. The client renders the wash from those offsets and turns the book to the cited page.

**Implementation skills**: `chat` (`.agents/skills/chat/`) · `web-design-guidelines` (`~/.claude/skills/web-design-guidelines/`)

## Rationale

The deciding force is the line wrap property of stored pages. It eliminates the naive version of this feature outright, and once you accept that a tolerant matcher has to be written, the question becomes only where it lives. Python wins that on evidence: `api/tests/` already holds ten test modules including `test_textutil.py`, and this matcher's correctness depends entirely on being run against real Gutenberg text with its curly quotes, em dashes and wraps intact. The browser is where this project has the least ability to prove anything works.

Returning offsets rather than just the quote is what makes P8 and P9 cheap. Both replay a past turn, and a stored offset pair replays as a pure render. Storing the quote alone would mean re-matching on every history render, against page text that uploads can change by being re-parsed. The columns cost nothing today because `turns` is empty, and `api/db.py` has no migration system, so this is genuinely the last moment adding them is free.

Option 3 was rejected on honesty rather than cost. It cannot fail, which is seductive for a demo, but it lights the sentence most similar to the question rather than the sentence the answer used. The product's entire differentiation is that it does not make things up, and a citation that is confidently approximate is the same failure the Prism refusal gate exists to prevent, moved one step later in the pipeline. Option 4 is the correct long term answer and should be revisited if this becomes a real product, but it spends its cost on the one design simplification that is currently carrying the whole retrieval story.

The client side half is nearly free, which also favoured this shape. `web/components/reader/SelectionLayer.tsx` already turns a string into a `[start, end]` range and renders `text.slice()` around a `<mark>`. The citation wash is that same component with offsets arriving from the server instead of from a browser selection, and the tokens from spec 0001 in place of the neutral selection styling.

## Feature design

**Data model sketch**:

Four nullable columns are added to `turns`. Nothing else in the schema changes.

| Column | Type | Null | Meaning |
|---|---|---|---|
| `citation_page_no` | INTEGER | yes | The page the quote was located on. Null when the quote was not located. |
| `citation_text` | TEXT | yes | The sentence the model quoted, after trimming. Null when the model returned no quote. |
| `citation_start` | INTEGER | yes | Character offset into `pages.text` for that page. Null when not located. |
| `citation_end` | INTEGER | yes | End offset, exclusive. Null when not located. |

`turns.page_no` keeps its existing meaning: the page the reader was on when they asked. It is not the cited page, and the two are frequently different. This spec pins that distinction because the column name does not carry it.

**State transitions**:

A citation moves through three terminal states on one turn, decided inside the `/ask` request and never changed afterwards:

```
no quote        model returned no quote field        citations: []
unlocated       quote present, pattern found nothing  citations: [{page_no: null, start: null, end: null, text}]
located         quote found in a candidate page       citations: [{page_no, start, end, text}]
```

**API surface**:

| Endpoint | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/books/{id}/ask` | POST | `text` or `audio` (req), `lang` (req), `at_page` (req), `selected_text` (opt) | `turn_id`, `grounding`, `answer`, `citations[]` with `page_no`, `text`, `start`, `end`, `turn_back`, `audio_url` | bearer | 403 unauthenticated, 402 credits exhausted, 422 invalid body |

`citations[]` carries at most one entry. The existing `page_no` and `text` fields keep their names; `start` and `end` are added. This is a change to the contract `docs/core.md` says to freeze on day one, made before P5 implements it and before any client depends on the current shape.

**Value sourcing**:

| Action | Value produced or displayed | Source |
|---|---|---|
| ask | `citations[0].text` | the `quote` field of the model's JSON reply, trimmed per AC-5 |
| ask | `citations[0].page_no` | the candidate page whose text the pattern matched; null when none matched |
| ask | `citations[0].start` and `.end` | the span returned by the search against that page's raw `pages.text`; null when none matched |
| ask | which pages are searched, and in what order | the page named by `at_page` first when `selected_text` was sent, then the pages from `retrieve_top_k` in rank order |
| ask | `answer` | the `answer` field of the model's JSON reply, capped at 250 characters by the existing `truncate_at_sentence` in `api/textutil.py` |
| ask | `grounding` | the Prism `noul` gate, unchanged by this spec |
| reader | the page the book turns to | `citations[0].page_no`; no turn when it is null or already open |
| reader | wash and margin rule colour | `--citation` and `--citation-rule` from spec 0001 |
| reader | the rail fallback text | `citations[0].text` when `citations[0].start` is null |
| history replay | the re-rendered highlight | `turns.citation_page_no`, `citation_start`, `citation_end`; never re-matched |

**Key invariants**:

- `start` and `end` are both null or both set. When set, `page_no` is also set, and `pages.text[start:end]` is a non empty string.
- At most one citation entry is ever returned, and at most one wash is ever on screen.
- `grounding` of `not_found` returns an empty `citations` list, and no chat or TTS call is made on that path.
- Only pages that were in the model's context are searched, and only pages belonging to the requested book.
- The quote is never passed to the text to speech path, including the AC-3 fallback.

**The matcher**:

Built character by character so that offsets stay exact against the raw page text. Runs of whitespace become `\s+`, the quotation mark and dash families become character classes, and every other character is escaped literally.

```python
_EQUIV = {
    "'": "['‘’]",
    '"': '["“”]',
    "-": "[-–—]",
}

def quote_pattern(quote: str) -> re.Pattern:
    out, prev_ws = [], False
    for ch in quote.strip():
        if ch.isspace():
            if not prev_ws:
                out.append(r"\s+")
            prev_ws = True
            continue
        prev_ws = False
        out.append(_EQUIV.get(ch, re.escape(ch)))
    return re.compile("".join(out))
```

Searching a candidate page is then `quote_pattern(quote).search(page_text)`, and a hit gives `start` and `end` directly. First page to match wins. A match longer than 300 characters is trimmed to its first sentence using the existing `_SENTENCE_END` boundary logic in `api/textutil.py`, and `end` is reduced to suit.

**The model contract**:

One chat call returns a small JSON object, which keeps the Devanagari answer and the English quote apart so that the 250 character cap and the text to speech path apply to the answer alone.

```json
{"answer": "<spoken reply in the reader's language>",
 "quote": "<one sentence copied exactly from the pages above, in English>"}
```

The prompt must state that the quote is copied character for character from the supplied pages and is never translated, since the answer itself is in Hindi or Marathi while the book is English. `reasoning_effort` stays `None` per `docs/core.md`, both for cost and to avoid the `content` of `None` failure. If the reply does not parse as JSON, the whole content is treated as the answer and no quote is recorded, which lands the turn in the `no quote` state rather than failing it.

**Security model**:

`/books/{id}/ask` already requires a verified Clerk user through the `get_current_user_id` dependency in `api/routes/ask.py`. This spec adds no new surface. The quote and its offsets describe text the caller can already read through `/books/{id}/pages`, so nothing new is exposed. The invariant that only pages of the requested book are searched is what keeps a quote from ever surfacing text belonging to a different book. `turns` rows stay user scoped, and the four new columns are returned only through the existing user scoped history route.

**Configuration required**:

None. This feature adds no environment variables, credentials or third party accounts.

**Critical test scenarios**:

- Happy path: a typed question about stoic control returns a citation whose `page_no` and offsets slice to a sentence genuinely containing the claim, and the reader turns to that page and washes it, verifies **AC-1** and **AC-2**.
- Line wrap: a quote whose stored form contains a hard newline in the middle matches and returns correct offsets, verifies **AC-4**.
- Punctuation drift: a quote returned with straight apostrophes against a page holding curly ones matches, verifies **AC-4**.
- Paraphrase: a quote that is not present word for word yields no offsets, no wash appears, and the quote renders in the rail beside the chip, verifies **AC-3** and **AC-4**.
- Over long quote: a model quoting a whole paragraph is trimmed to its first sentence rather than discarded, verifies **AC-5**.
- Refusal: an out of book question returns empty citations with no chat and no TTS row in `usage_log`, verifies **AC-6**.
- Replay: reopening a stored turn re-renders the identical highlight with no chat call in `usage_log`, verifies **AC-7**.
- Mark conflict: asking about a selected passage and receiving a citation on the same page leaves exactly one marked range, verifies **AC-8**.
- Auth: an unauthenticated call to `/ask` is refused with 403 and writes no turn.

## Build plan

`docs/core.md` defines each phase as a vertical slice with one demo able done when, and no `AGENTS.md` or scope header records a different delivery strategy, so this plan is ordered as one thin end to end thread that is demo able as early as possible, then thickened. The schema change comes first only because it is free today and not tomorrow.

1. Add the four `citation_*` columns to the `turns` table in `api/db.py`, satisfies **AC-7**
2. Add `quote_pattern` and the trimming helper to `api/textutil.py`, with tests against real page text carrying wraps, curly quotes and em dashes, satisfies **AC-4**, **AC-5**
3. Add the JSON answer and quote contract to the chat call, including the parse failure path, satisfies **AC-1**, **AC-9**
4. Resolve the quote against the candidate pages in rank order and return one citation entry from `/books/{id}/ask`, satisfies **AC-1**, **AC-3**, **AC-6**
5. Persist the resolved citation onto the turn row, satisfies **AC-7**
6. Render the wash and the margin rule in the reader from the returned offsets, reusing the range slicing pattern from `SelectionLayer`, and make it replace any existing selection mark, satisfies **AC-2**, **AC-8**
7. Turn the book to the cited page when it differs from the open page, satisfies **AC-2**
8. Render the rail fallback when offsets are null, satisfies **AC-3**
9. Re-render a stored highlight from the turn columns on the history path, with no re-match, satisfies **AC-7**

## Consequences

**Positive**:

- The central demo claim becomes true rather than approximately true: the lit sentence is the one the answer actually quoted, not the one that merely scored well.
- The storage design is untouched, so retrieval stays a numpy dot product over about 280 page vectors and the one chunk per page simplification survives.
- History and spaced re-ask replay a highlight for free, which matters because P9's whole done when is reopening with no new charge.
- The failure path shows more rather than less: an answer that cannot be anchored still displays what it claims to rest on, which is stronger for credibility than a silent miss.
- The client work is small, because the range rendering already exists and only needs different inputs and the spec 0001 tokens.

**Negative / tradeoffs**:

- The citation now depends on the model following a format instruction. A prompt edit can remove every wash in the product without breaking a single test that does not assert on real model output.
- Tolerance is deliberately narrow. A model that drops a comma or expands an abbreviation loses the highlight, and the reader is told only implicitly, by the quote appearing in the rail instead of on the page.
- Four nullable columns on `turns` for one feature, in a table that has no migration system behind it.
- Turning the book automatically can pull the page away from a reader who was mid page when the answer landed.
- `docs/core.md` and this spec now disagree about whether a second mapping step is needed, until the Follow-up correction lands.
- The real match rate is unknown until P5 runs against live model output. If it turns out poor, the fallback is visible but the feature is weakened, and the rejected fuzzy option becomes worth reconsidering under time pressure, which is the worst moment to weigh it.

**Neutral**:

- The JSON reply costs a few more output tokens per turn. Chat is about two percent of a turn's cost, so this is immaterial against a budget dominated by text to speech.
- `api/routes/ask.py` currently returns a fixture citation shaped `{page_no, text}`. That shape survives and gains two fields, so P5 extends the stub rather than replacing it.
- Sentences cannot straddle a page boundary, because `paginate` flushes whole paragraphs, so there is no cross page citation case to handle.

## Follow-up

- [ ] Correct the Chunking paragraph in `docs/core.md`. It claims the citation needs no second mapping step, which is the gap this spec exists to close.
- [ ] Measure the real match rate during P5 against live model output on *Meditations*, and record it. If it sits below roughly seventy percent, the narrow tolerance is the wrong call and this spec needs revisiting before P6 rather than during the demo.
- [ ] `design-explorations/reader-core.manifest.md` documents a file that was deleted on 2026-12-23. Its surviving content is the gap analysis this spec now supersedes, so the manifest can be deleted.
- [ ] Spec 0001 already carries a contrast check for `--citation` over `--paper`. That check now has a second reason to happen, since this spec makes the wash the primary evidence surface.
- [ ] No root `AGENTS.md` exists. The matcher's tolerance rule and the never send the quote to text to speech rule are project wide conventions and belong there once one is created, alongside the items spec 0001 already flags.
- [ ] The Sarvam `chat` skill in `.agents/skills/chat/` shapes the JSON reply and the `reasoning_effort` setting this spec depends on, and is not referenced in any `AGENTS.md`.
