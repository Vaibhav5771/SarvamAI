# reader-core.html — data manifest

Counted from `api/data/app.db` and the route stubs in `api/routes/` on 2026-12-23. Every data bound element in the exploration, and whether real data exists behind it today.

| Element | Field path | Class | Count |
|---|---|---|---|
| Book title in the top bar | `books.title` | ✅ Real | 4/4 |
| Page x of y | `books.n_pages` | ✅ Real | 4/4 |
| Page body text | `pages.text` | ✅ Real | 1174/1174 |
| Printed page label (folio) | `pages.source_page` | ✅ Real | 1174/1174 |
| User avatar | Clerk session | ⚠️ Sometimes | 2 users seeded; Clerk may return no image |
| Spoken question (Devanagari) | `turns.question` | ❌ Aspirational | 0/0 rows; `/ask` is stubbed |
| Answer (Devanagari) | `turns.answer` | ❌ Aspirational | 0/0 rows; route returns `"(fixture answer)"` |
| Grounding chip | `turns.grounding` | ❌ Aspirational | 0/0 rows; route hardcodes `from_book` |
| **Cited sentence span** | `citations[].text` | ❌ **Aspirational, and unmodelled** | route returns `"(fixture citation)"`; see the gap below |
| Turn-back prompt | `turns.turn_back` | ❌ Aspirational | 0/0 rows |
| History rail entries | `turns` | ❌ Aspirational | 0/0 rows |
| Memory list facts | `memory.fact` | ❌ Aspirational | 0/0 rows |
| Comprehension score | `turns.score` | ❌ Aspirational | 0/0 rows; not drawn in any variant, but P7 needs it |
| Spoken audio | `audio` / `audio_url` | ❌ Aspirational | 0/0 rows; route returns `None` |
| Vectors behind retrieval | `vectors.vec` | ❌ Aspirational | 0/0 rows; P5 populates these |

## The one gap that is not just unbuilt

Every ❌ above is ordinary: the table exists, the phase that fills it has not run. One is different and should be resolved before any variant is implemented.

**The exploration highlights an exact sentence inside a page. Nothing in the schema can express which sentence.**

`pages`, `chunks` and `vectors` are all keyed `(book_id, page_no)`. Retrieval returns a page. `docs/core.md` states that because a retrieved chunk is a page, `ai-citations` can light the sentence "without a second mapping step" — but knowing the page does not identify the sentence within it. Page 13 is roughly 1,500 characters and about nine sentences; the amber wash covers one of them.

Three ways to close it, cheapest first:

1. **Have the chat model return the supporting sentence verbatim** in its response, then string match it in the page text client side. No schema change, no extra call, and it fails soft: no match means no wash, and the chip still shows. Fragile against any paraphrase, so the prompt has to demand an exact quote.
2. **Add `citations[].start`/`end` character offsets** to the `/ask` response and have the gate step compute them. Robust, and makes the wash exact. Costs a schema touch on `turns` if you want to replay a highlight from history, which P8 does want.
3. **Store sentence level chunks** alongside page chunks. Most correct and most expensive; it breaks the one chunk per page design that keeps retrieval and citation the same unit, which is the simplification the whole storage decision rests on.

Option 1 is the right call for a six day build, but it is a decision, not a build detail, and it belongs in the spec before P5 rather than being improvised during it.

## Note

All four variants draw the same fixtures, so the comparison is about layout and hierarchy only. Variant D additionally renders the citation as a standalone card rather than in a page, which is the only variant where the gap above is less visible but equally present.
