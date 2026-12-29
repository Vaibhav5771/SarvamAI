# Sarvam Year-End Hackathon — "Read More Books"

## Context

Sarvam AI Year-End Hackathon, **Dec 25–30 2026**, online, submissions close Dec 30.
Seven tracks, one winner and one mystery reward each. Entering **"Resolution: Read
More Books — build something that helps people read more and remember it."**

The "Post More Online" track is judged on the build journey rather than a separate
build, so documenting this project publicly enters a second track at no extra build
cost. Plan for it from day one, not on day six.

**What we are building.** You read English non-fiction. You think in Marathi or
Hindi. The book should too. Upload a book or pick one from the shelf, turn its pages,
hold a button and ask it anything out loud in your own language — it answers from the
text, lights up the exact sentence it answered from, then turns the question around
and makes you apply the idea to your own life before moving on. What you understood
accumulates into a memory list you can correct. The conversation *is* the retention
measurement; there is no quiz screen.

**Starting point.** As of Dec 23, still an empty workspace at `C:\Users\vaibh\SarvamAI`
containing only the 13 Sarvam skill docs under `.agents/skills/` and this file. No
application code, and **not yet a git repository** — worth fixing before a six-day
build with a cut line. API key verified working (`GET /v2/models` → HTTP 200). Python
`sarvamai` SDK not yet installed.

**Capacity.** Solo, ~40 hours across six days.

## What the field already does

Checked before committing to the feature set. Nobody combines all three axes:

| | mother-tongue voice | page-anchored citation | forced retrieval back |
|---|---|---|---|
| Rebind | partial | yes | no |
| ReadHelp.ai | word-level only | yes | no |
| Chapterly | no | no | yes |
| Sinai / TalkBook / READL | voice, English-ish | no | no |
| Readwise / Screvi / Glasp | no | no | passive resurfacing only |
| **This build** | yes | yes | yes |

That intersection is the submission. Four features are borrowed from the read:

| From | What we take |
|---|---|
| **ReadHelp.ai** | The two-layer gate — retrieve, verify support, **refuse before calling the LLM** — plus a grounding label on every answer |
| **Rebind** | Ask anchored to a selected passage, not a floating chat box. And History as a first-class archive, not a settings screen |
| **Chapterly** | The comprehension score schedules when a question comes back at you |

What we refuse to copy: Rebind's closed shelf and ₹120/yr wall, ReadHelp.ai's ChromaDB
and word-level-only translation, Chapterly's highlight-import step, and everyone's
streaks. Rebind's "no catching up, no streak" stance is the right one.

Three competitor weaknesses are worth naming because they are our demo beats.
Rebind's AI can only answer from pre-recorded expert commentary. Chapterly needs you
to have already read the book elsewhere and highlighted it. And every generic PDF chat
tool cites "the 34th page of the file," which stops matching the printed page the
moment the file is trimmed — which is what decision 10 exists to beat.

## Decisions

| # | Decision | Chosen |
|---|---|---|
| 1 | Which half of the brief | **Remembering**, not reading volume |
| 2 | Language axis | **Book in English, recall in the reader's mother tongue** |
| 3 | Book source | **User uploads their own PDF + 3–4 pre-loaded Gutenberg titles.** A PDF with text: up to 600 pages, read free on our server. A scan: up to 50 pages, by Doc AI (27 Dec) |
| 4 | Core loop | **Conversation with the book** |
| 5 | Dynamic | **Two-way — it answers, then makes you apply the idea** |
| 6 | Interface | **A hands-free call: tap once, then just talk, and speak over it to interrupt** (26 Dec, replaces push-to-talk, half-duplex) |
| 7 | Languages | **Hindi, Marathi, English tuned; all 11 behind a picker.** Built 29 Dec: three buttons and eight under "More", for Smriti, the reading panel, audiobooks and the sign-up form |
| 8 | Frontend | **React + Tailwind v4 + shadcn, built around KokonutUI `page-flip`** |
| 9 | Backend | **Next.js frontend + separate Python FastAPI service** |
| 10 | Citations | **True source page where one exists; display pagination separate** |
| 11 | Storage | **SQLite + numpy brute-force vector search** |
| 12 | Identity | **Full Clerk login wall** — seeded demo account ships in the submission notes |
| 13 | Core page layout | **The book in the reader's hands in the 3D reading hall, Smriti's sphere in a panel beside it** (27 Dec, replaces the two rails). There is no shelf page and no reader page. History and typing open from buttons |
| 14 | Answer length | **Hard cap ~250 characters spoken** — cost and voice UX, same decision |
| 15 | Refusal gate | **`sarvam-prism` `noul` before the LLM** for a question about a topic. A question about the whole book skips it and is checked by its quotes instead (27 Dec) |
| 16 | TTS engine | **`bulbul:v4-flash` in production; device `speechSynthesis` in dev and as the 402 fallback only** |
| 17 | Demo order | **Hindi voice first, the turn-back as the reveal** |

Decisions 4 and 9 went against my recommendation and are recorded as the user's call.
Decision 4 carries a known risk — RAG-chat-over-a-PDF is the most common AI demo there
is — which decision 5 exists to answer.

Decision 12 also went against my recommendation. A login wall costs a judge their
first thirty seconds; anonymous device sessions would have carried memory and history
just as well. Recorded as the user's call, mitigated with a seeded demo account.

### Why no vector database

A book is ~280 chunks. At 768 dimensions that is under 1 MB of floats. A numpy dot
product over 280 vectors beats a network call to any vector store. Installing pgvector
or Chroma here would be the single most likely over-engineering mistake in this build.
ReadHelp.ai, the closest open-source build to this one, uses ChromaDB. Do not follow.

### Why the refusal gate sits above the cut line

One confidently invented citation on camera loses the track. The gate is a Prism
`noul` call at ₹0.006 and ~0.15s that prevents a ₹1.30 chat-plus-TTS call on a
question the book cannot answer. It pays for itself about 200 times over, and it
turns "it never makes things up" into something demonstrable rather than claimed.

**The one exception (27 Dec): questions about the book as a whole.** "Tell me the most
famous quote", "summarise this book" and "what is the main idea" were nearly always refused
(0.36 to 0.41 against a threshold of 0.5), because no three pages can show which quote is best
or sum up a book. In a call, the Prism request that already sorts each remark also asks
whether it is about the whole book. At 0.85 or more:

- the gate is skipped, and the LLM answers from the 6 closest pages instead of 3;
- it must quote those pages. If no quote is found word for word in them, the reply is
  `not_found`. This refusal does cost a chat call;
- it never calls a line famous, because the pages can't show that. It offers a striking one.

A question about a selected passage always goes through the gate. So does `/ask`, which
doesn't sort remarks. Off-topic questions ("who won the world cup?", "a famous quote by
Gandhi") score under 0.3 for whole-book, so they are still refused before the LLM.

## Architecture

```
Next.js (Vercel)                     FastAPI (Google Cloud VM, see deploy/)
┌──────────────────────────┐         ┌───────────────────────────────────┐
│ Clerk wall               │         │ auth: verify Clerk JWT (JWKS)     │
│ ┌────┬──────────┬──────┐ │  HTTPS  │ ingest: gutenberg | doc-ai parse  │
│ │hist│ page-flip│ ❝ans │ │ Bearer  │ paginate → chunk → embed (batched)│
│ │mem │ citations│ turn │ │ ──────► │ retrieve: numpy cosine, top-k 3   │
│ │    │          │ mic  │ │         │ gate: sarvam-prism noul  ← refuse │
│ └────┴──────────┴──────┘ │         │ converse: 105b-conversations      │
│ file-upload status-island│         │ score: sarvam-prism noul + score  │
└──────────────────────────┘         │ stt: saaras:v4  tts: bulbul v4    │
                                     │ cost.py: every call ledgered      │
                                     │ SQLite: books, pages, chunks,     │
                                     │   vectors, turns, memory,         │
                                     │   audio cache, usage_log          │
                                     └───────────────────────────────────┘
```

Vercel → the API is **cross-origin**, so the Clerk `__session` cookie never arrives.
`getToken()` plus an `Authorization: Bearer` header on every call, and FastAPI CORS
must allow that header. One fetch wrapper in `lib/api.ts`; nothing else talks to the
API directly.

### Models and settings

| Job | Model | Notes |
|---|---|---|
| Conversation | `sarvam-105b-conversations` | 32K, tuned for dialogue. **Set `reasoning_effort=None` or `max_tokens` ≥ 500** or `content` comes back `None` |
| Embeddings | `embeddinggemma-2` | 768-dim. Prefixes are **required**: `task: search result \| query: ` for queries, `title: {book} \| text: ` for pages. **Batch ~50 per request** |
| Speech in | `saaras:v4`, `mode="transcribe"` | WebM accepted directly |
| Speech out | `bulbul:v4-flash` | `aparna_hi_customer` (hi-IN), `ishita_mr_conversational` (mr-IN), `simran_en_customer` (en-IN) |
| Refusal gate | `sarvam-prism` | `noul`: do these excerpts support the question? Runs **before** the LLM, except for whole-book questions |
| Comprehension score | `sarvam-prism` | `noul` + `score` in one request; ₹0 output |
| PDF ingestion | `doc_ai.parse()` | `output_format: "md"` via `request_options={"additional_body_parameters": {...}}` — Python only exposes it this way |

**Prism returns probabilities and no explanation.** It gates and it scores; the
one-line "you got the control part, you missed the dichotomy" has to come from a short
chat call. Do not try to get a reason out of Prism.

### Chunking

**One chunk per display page**, ~1,500 characters, split on paragraph boundaries. This
makes retrieval and citation the same unit — a retrieved chunk *is* a page, so
`ai-citations` can light up the sentence without a second mapping step.

## Cost

Priced before building, because it changed several decisions. **₹100 free credits per
verified user.**

| Service | Price |
|---|---|
| `sarvam-105b-conversations` | ₹10 / 1M input · **₹0.25 / 1M cached** · ₹25 / 1M output |
| `embeddinggemma-2` | ₹2 / 1M input, ₹0 output |
| `sarvam-prism` | ₹4 / 1M input, ₹0 output |
| Speech-to-text | ₹0.38–0.49 per minute, billed per second |
| **Text-to-speech** | **₹2.60–3.00 per 1,000 characters** |
| **Doc AI Parse** | **₹0.375–0.50 per page** |

One full turn — spoken question, answer, turn-back, spoken reply, score, verdict:

| Step | Cost |
|---|---|
| STT question (10s) | ₹0.07 |
| Embed query | ~₹0 |
| Prism gate | ₹0.006 |
| Chat answer (2,000 in / 300 out) | ₹0.03 |
| **TTS answer (250 chars)** | **₹0.70** |
| **TTS turn-back (120 chars)** | **₹0.34** |
| STT reply (15s) | ₹0.10 |
| Prism score | ₹0.003 |
| Chat verdict | ₹0.01 |
| **TTS verdict (80 chars)** | **₹0.22** |
| **Total** | **≈ ₹1.45** |

**TTS is ~86% of a turn. Chat tokens are 2%.** Optimising LLM tokens is the wrong
target; optimising *characters sent to TTS* is the whole game. ₹100 buys roughly
**69 full voice turns** — for six days of development *and* the demo.

Embedding a 280-page book costs ₹0.26. Ingest is not the problem. But **a 250-page
PDF upload at ₹0.40/page costs ₹100 — the entire free credit on one book.** That is
why uploads ship with a 50-page cap and sit second on the cut line.

*Changed 27 Dec:* only a scan goes to Doc AI, and only scans keep that cap, with a limit a day for all readers together (`SCAN_DAILY_PAGES`, 50 pages
or about ₹22). A PDF with text is read on our own server for nothing, up to 600 pages: a 37-page one took 0.06 s. Filling in its card costs about ₹0.03, and making
280 pages searchable ₹0.26.

### Guardrails

- **Cap the spoken answer at ~250 characters** in the prompt *and* with `max_tokens`,
  then truncate at a sentence boundary. Better half-duplex UX anyway.
- **Cache synthesised audio** by `hash(text, speaker, language_code)` on the
  persistent disk. The spaced re-ask replays the same turn-back, so it costs ₹0.
- **Never send citation or page text to TTS.** Citations are read, not spoken. *Audiobooks are the one
  exception (27 Dec, the user's decision), under their own rules, below.*
- The refusal is the same sentence every time, so it is paid for once per language, when it is first heard. Nothing is made
  in advance: only a language somebody chose may cost anything (29 Dec, the user's rule).
- **Build on `TTS_ENGINE=device`** in development and flip to `sarvam` only to check
  voice quality. Saves ~₹50 across ~40 dev turns: half the credit.
- **Device TTS again as the 402/429 fallback**, so the demo degrades to a robotic
  voice instead of silence. ~20 minutes to build.
- **Never device TTS as the primary engine.** Three reasons: this is a Sarvam
  hackathon and `bulbul` is the flagship; `mr-IN` does not exist on many Windows
  Chrome installs, so decision 7 breaks outright; and shipping it would reproduce
  ReadHelp.ai's single named weakness on the exact axis we lead with. Call
  `speechSynthesis.getVoices()` at runtime and degrade mr-IN → hi-IN → en-IN.
- **Every voice is a woman's** (29 Dec, the user's rule): Smriti, the narrators and the device voice. Browsers don't say which
  voice is a woman's, so `web/lib/deviceSpeech.ts` goes by name, and stays silent where it finds only men. The one exception is
  LibriVox's recordings, which are read by volunteers, men and women.
- **`reasoning_effort=None`** — reasoning bills as *output* at ₹25/1M. Cheaper,
  faster, and it dodges the `content=None` bug. Three wins, one flag.
- **Stable prefix first** in the prompt so caching can hit ₹0.25 instead of ₹10.
  Cached pricing is published for 105B but the documented `x-session-affinity` header
  is gemma4-only — verify from `usage`, do not assume.
- **Batch every Prism question about one state into one request.** State is billed
  once: 153 tokens batched vs 181 split.
- `api/cost.py` ledgers every call into `usage_log`. Also good material for the
  social track: what six days of Indic voice AI actually cost.

### Audiobooks (27 Dec)

A page read out costs about ₹4, its translation about ₹0.01, and all four books about ₹4,500. So:

- **Nothing is made before it is about to be heard.** A page is cut into clips of up to 700 characters, and each is made
  when the player fetches it, some 12 seconds ahead. The first is short, so the voice starts within a few seconds.
- **The listener is asked before every new page.** A clip once made is kept and is free for everybody.
- **Only the author's words are read out**: no introductions, footnotes or bracketed remarks by an editor (half of The Art of War).
- **Free recordings come first** (29 Dec). 92 of the 105 books have been read out whole, in English, by LibriVox's volunteers
  (`api/recordings.json`). archive.org sends the sound, so it costs no credits, no disk and none of the server's traffic. The tablet starts with
  the recording wherever there is one, and Sarvam's voice is a choice beside it. Keeping all of it in Sarvam's voice was worked out and
  rejected: about ₹2.5 lakh, 1,640 hours and 260 GB. A recording's parts are not our pages, so it never moves the bookmark.
- **A daily limit on new narration**, for all listeners together: `NARRATION_DAILY_CHARS`, 10,000 characters or about ₹28.
  Past it, what was made before still plays. The ledger has it as `audiobook`.

A question asked while listening goes through the same gate as any other, with the page being heard always among the excerpts.
"What does he mean by that?" scored 0.38 there and was refused, as no excerpt can be said to answer it. So a second Prism question asks whether
it is about that passage (0.44 and up against 0.17 and under for off-topic ones; threshold 0.3). What passes only that must quote the book, or is
refused. Questions about other books are refused too.

### Languages (29 Dec)

Sarvam hears and translates 23 languages, but answers (105B) and speaks (Bulbul) in 11, so the app has those 11. `api/languages.py` and
`web/lib/languages.ts` list them, and a test compares the two. Smriti's fixed lines in the eight newer ones are in `api/words/`. They were
written and reviewed by a model: no native speaker has read them yet.

- **The preferred language** is in the reader's Clerk account (`unsafeMetadata.language`), where the sign-up form puts it too. Every later
  choice, wherever it is made, replaces it. Who has none is asked by Smriti in the hall before anything else, and English is spoken until they choose.
- **Guests are asked every time**, on each login and each reload. They share one account, so nothing is saved to it.
- **Bulbul v4 has no woman's voice in Punjabi**, so Smriti speaks it with v3's `ishita`. The narrators of Punjabi, Bengali and Malayalam
  are of v3 too, as v4 has no second woman there who is clearly one. v3 costs ₹30 for 10,000 characters instead of ₹20.
- **Odia is `od-IN` everywhere but in Saaras' live service**, which calls it `or-IN`.
- Asked live about Meditations, two fair questions and one about cricket in each of the eight: all eight cricket questions were refused, and so were
  two of the sixteen fair ones (one in Odia, one in Tamil).

### The hall's guide (27 Dec)

In the hall no book is open, so nothing can be quoted, and the rules above can't check an answer. One Prism request sorts each remark instead
(about ₹0.004), measured that day in three languages; the scores are beside the thresholds in `api/intent.py`:

- **Off topic** (sport, weather, sums): a fixed line, without the LLM.
- **A wish to go somewhere** ("take me to Mystery"): a fixed line and a walk, without the LLM. Asked for a book, the LLM names it and code finds its cabinet.
- **What Meditations, Walden, The Art of War or The Prince says about something**: a fixed line that sends the reader to the page, where the
  answer comes with its quote. The LLM once made up what Meditations says about anger.
- **The rest** goes to the LLM with the hall's facts and all 105 titles, each with its cabinet, as a cacheable prefix. Code checks every title it says is here,
  and its cabinet: a wrong one is tried once more, and then not said. Anything beyond the library's records is marked as general knowledge. That mark is the
  model's own word, so it is a help and no proof.

Introductions of places are fixed lines, so each is paid for once per language: about ₹4 for all of them. A spoken question costs about ₹0.80, nearly all voice.

### The solar system (29 Dec)

At its table a remark can be a wish for the model, and one more question in the same Prism request finds out which of 20 it is. Measured that day with 44 remarks in
English, Hindi and Marathi: 42 right. A wish gets a fixed line in the reader's language, so each is paid for once; only a date goes to `sarvam-105b-conversations`, to be
read out of the remark. Questions about the sky are answered there from general knowledge, and say so. The new lines in the eight newer languages were written by a model, like
the others: no native speaker has read them.

### Rate limits (Pay-as-you-go)

`sarvam-105b` 60/min · embeddings and decisions 120/min · STT 150/min · TTS 150/min ·
Doc AI 200/min. Exceeded → `429 rate_limit_exceeded_error`. Retry only `429`/`502`/
`503` with backoff; fix `4xx`. Solo, none of these bind except bulk ingest, and
batching the embeddings array solves that outright.

## API contract

Freeze this on day one. The frontend builds against it whether or not it is
implemented. Every route except `/health` requires a verified Clerk user.

```
GET  /health                                   → {ok}            (public)

GET  /books                                    → the library's own, and those this reader brought and saved
POST /books/upload      multipart file         → 202 {book_id, n_pages}   ≤40 MB, ≤600 pages, a scan ≤50
GET  /books/draft                              → the status of the book left on the front desk, or null
GET  /books/{id}/status                        → {state: reading|draft|failed|saved, pages_done, n_pages,
                                                   problem, english, form}
PUT  /books/{id}/form   {title, author, genre, about, on_shelf, audiobook}  → the same status
DELETE /books/{id}                             → 204, the book and all that was made from it
GET  /books/{id}/pages?from=&to=               → [{page_no, source_page, text}]

POST /books/{id}/ask    {audio|text, lang, at_page, selected_text?}
                        → {turn_id, grounding, answer, citations[],
                           turn_back, audio_url}
POST /books/{id}/reply  {audio|text, turn_id}
                        → {score, verdict_text, memory_delta, due_at}

WS   /listen            {token, book_id | hall: true, lang}, then 16 kHz 16-bit mono sound
                        → {event: ready|speech_start|partial|final|speech_end|idle|error, text}
POST /books/{id}/talk   {text, lang, at_page, selected_text?, mode?, turn_id?, listening?}
                        → {kind: question, ...as /ask} | {kind: reply, ...as /reply}
                          | {kind: greeting|goodbye|unclear, line, audio_url} | {kind: repeat|other}
GET  /hall/places?lang=                        → {place: {line, short, audio_url}}
POST /hall/talk         {text, lang, at, earlier?: [question, answer]}
                        → {kind: guide, line, go, general, audio_url} | the last two kinds of /talk
GET  /books/{id}/recording                    → [{title, seconds, url}] on archive.org, or 404
GET  /books/{id}/narration/{page}?lang=        → {page_no, n_pages, prev, next, next_saved,
                                                   clips: [{audio_url, chars, saved}]}
GET  /audio/{hash}      → WAV, made on the first request and kept
GET  /books/{id}/memory                        → [{fact, confidence, page}]
GET  /books/{id}/history?type=&q=              → [{turn_id, ts, question,
                                                   answer, pages[], score}]
GET  /books/{id}/due                           → [{turn_id, page, question}]
```

The reading hall uses `/listen` and `/talk`. Nobody presses a button to say "this is my
answer", so `/talk` asks Prism what kind of remark it heard, and hands it to the same code
as `/ask` and `/reply`. A remark too broken to understand is `unclear`: Smriti asks to hear it
again instead of saying the book has no answer, and no turn is saved. Its `audio_url`s are promises: a clip nobody listens to is never
made or paid for. An open microphone costs about ₹0.44 a minute, so `/listen` hangs up
after 90 seconds without speech.

`grounding` is one of `from_book`, `partial`, `not_found`. On `not_found` **neither
the LLM nor TTS is called** (a whole-book question is the exception: it is refused after the
LLM, and still without TTS) — `answer` is a fixed refusal string, `citations` is
empty, and `audio_url` points at the pre-synthesised clip.

### SQLite schema

```
users      clerk_user_id PK, created_at
books      id, title, source (gutenberg|upload), owner_user_id NULL, n_pages,
           and for an upload: author, genre, about, lang, on_shelf, audiobook,
           state, pages_done, problem, created_at
pages      book_id, page_no, source_page, text
chunks     book_id, page_no, text
vectors    book_id, page_no, vec BLOB (768 float32)
turns      id, user_id, book_id, page_no, question, answer, grounding,
           selected_text, turn_back, reply, score, due_at, ts
memory     id, user_id, book_id, fact, confidence, page_no,
           last_asked_at, interval_days
audio      hash PK, text, speaker, language_code, path, created_at
usage_log  id, service, units, unit_type, est_paise, turn_id, ts
```

Gutenberg seeds have `owner_user_id = NULL` and are readable by everyone. Beyond the first four they come from `api/library_books.json`, 101 of the
hall's 105 titles (no other title stands on a shelf), imported one by one in the background after a start; a book is made searchable by its first question, about ₹0.50. They must be free in the US **and** in
India: author, translator and editor all died before 1966 (`tools/library-books/make.py`). Uploads are
owned: `auth.readable_book` stands before every `/books/{id}/…` route and answers 404 to anybody else, and `/listen` asks the same. The PDF itself
is never stored. A title or author Smriti suggests is only kept if it stands in the file. `turns` and `memory` are always user-scoped — never return another user's rows.

## Layout

```
≥1024px        ┌─────┬────────────┬──────┐
               │hist │            │ ❝ans │
               │ p12 │  page-flip │ p.47 │
               │ p31 │    book    │ ──── │
               │ p47 │ [highlight]│ turn │
               │ ─── │            │ back │
               │ mem │  ◀ 12  ▶   │ mic  │
               └─────┴────────────┴──────┘

520–1024px     left rail collapses behind a button, slides over as a sheet
<520px         single-page book; conversation becomes a bottom sheet with a mic
               peek state; history moves to its own route
```

Two rails is the heaviest of the three layouts considered and the weakest on mobile,
so the collapse is a named phase with its own budget, not a last-hour fix.

## Phases

Each phase is a vertical slice with one demo-able done-when.

**P0 (Dec 23–24) — environment only.** `pip install "sarvamai>=0.1.43"` (floor for
`client.decisions`). Key from env. Check the credit balance. Clerk account created.
Gutenberg 2680 pulled to disk. Deliberately no application code: building before
Dec 25 may breach the rules, and this phase is defensible either way.
*Done when:* `/v2/models` → 200 and the raw text is on disk.

**P1 (Dec 25) — installation, scaffold, cost ledger.** Next.js + Tailwind v4 +
shadcn, KokonutUI registry. FastAPI + venv. Full SQLite schema written once,
including the P8/P9 columns. `cost.py` before anything exists to wrap.
`TTS_ENGINE`/`STT_ENGINE` flags reaching the frontend. Every route stubbed.
*Done when:* both services boot, the browser calls `/health` cross-origin, and one
call lands in `usage_log`.

**P2 (Dec 25) — identity.** Clerk middleware, `ClerkProvider`, `<SignIn>`. One fetch
wrapper doing `getToken()` + Bearer. `clerk_backend_api.authenticate_request()` as a
FastAPI dependency with `authorized_parties` set. Seed the demo account.
*Done when:* unauthenticated curl → 401, signed-in browser → 200, `users` has a row.

**P3 (Dec 25) — shelf and ingest.** Gutenberg fetch, boilerplate strip, paginator,
`source_page` recorded separately. Seed 3–4 titles.
*Done when:* the shelf shows *Meditations* and `/pages` returns ~278 clean pages.

> Day 1 is P1+P2+P3 ≈ 10–11h. Auth pushes the reader half a day later than planned.
> If Dec 25 runs out, finish P3 on Dec 26 and compress P6. Never slip P7.

**P4 (Dec 26) — reader core.** `page-flip` with real text, three-column shell,
selection layer holding `selected_text`.
*Done when:* you flip through *Meditations* and a selected passage stays lit.

**P5 (Dec 26) — ask.** Batched embeddings, numpy retrieval at top-k 3, the Prism
refusal gate, then the LLM. Answer capped at 250 chars. `ai-citations` on real
`source_page`. Confirm from `usage` whether cached input is actually billing at ₹0.25.
*Done when:* a typed question lights the sentence it answered from and genuinely
contains the claim — and an out-of-book question returns `not_found` with no LLM call.

**P6 (Dec 27) — voice.** Hold-to-talk with a 20s hard stop, `saaras:v4`,
`bulbul:v4-flash`, the audio cache, the device fallback, `synced-transcript`.
*Done when:* you hold, speak Hindi, hear Hindi in under ~6s; asking twice makes no
second TTS call; and a forced 402 still speaks.

**P7 (Dec 28) — turn-back and scoring.** The differentiating phase. Protect it. One
batched Prism request (`understood` noul + `depth` score). Threshold on probability,
never `confidence`. **Calibrate Indic thresholds today.** `verdict_text` from a short
chat call, capped ~80 chars. Memory rows from confident turns only, in the reader's own words (29 Dec).
*Done when:* a spoken conversation grows the memory list, and a deliberately wrong
answer is not recorded as understood.

**P8 (Dec 28) — left rail.** History, searchable and user-scoped; clicking a turn
flips the book to its page. Correctable memory list.
*Done when:* the rail shows a real session and jumps the book.

**P9 (Dec 29) — spaced re-ask.** `due_at` from the score, `/due` on session open,
cached audio replayed.
*Done when:* reopening asks you one thing you got wrong, with no new TTS charge.

**P10 (built Dec 27, at the front desk of the hall) — PDF upload.** 50-page cap for scans. Doc AI Parse, 20 pages per request.
Persist the markdown; never re-parse.
*Done when:* an uploaded PDF holds a voice conversation, and the cost is ledgered.

**P11 (Dec 29) — responsive and polish.** The layout collapse above. Surface 402 as a
real UI state with a quiet "using device voice" badge.
*Done when:* the whole loop works on a real phone.

**P12 (Dec 29–30) — ship.** Deploy both, persistent disk (SQLite, vectors and the
audio cache all live on it). Clerk production keys. Demo video, Hindi voice first.
Social post. Submit.

### Cut line, in order

1. P9 spaced re-ask (keep the score in SQLite, drop the scheduler)
2. P10 PDF upload — the most expensive feature in the build
3. P8 left rail (show the score as a number, drop the archive)
4. Any KokonutUI component beyond `page-flip`, `ai-voice`, `ai-citations`
5. Marathi and English tuning (ship Hindi only)

Never cut: the turn-back mechanic, or the refusal gate. The first is the entire
differentiation; the second is what keeps it credible on camera.

## Verified gotchas

- **`content` can be `None`** — reasoning eats the token budget. `reasoning_effort=None` or `max_tokens` ≥ 500, and check `reasoning_content` regardless.
- **Empty WebM blob** → `400 Failed to read the file`. Check `blob.size > 0` before upload.
- **STT REST caps at 30 seconds.** The record button must stop itself; we stop at 20.
- **Doc AI Parse caps at 20 pages per request.** Chunk the submission.
- **Parse output comes from `get_download_url`, not `get_results`** — a ZIP. `get_results()` on a Parse job raises a pydantic `ValidationError` in Python.
- **Doc AI takes `language`, not `language_code`.** The wrong name is silently ignored.
- **TTS speaker must match the model.** v3 short names on `bulbul:v4-flash` return 400.
- **Prism type names are lowercase** and `noul` criteria keys are `"true"`/`"false"`. `{"yes": ...}` returns 422.
- **Prism `score` criteria is ordered, lowest first.** Reversing it flips the meaning: 3.83 vs 0.30 on the same state.
- **Threshold on the top probability, not `confidence`.** `confidence` is rescaled.
- **Indic answers clear a 0.9 Prism threshold far less often than English** — roughly 38% vs 69%. Our replies are spoken Hindi and Marathi, so an English threshold would mark almost every correct answer as not understood. Calibrate on real replies in P7.
- **Untrusted text goes in Prism's `state`, never in `instructions`.**
- **Clerk is cross-origin here.** Vercel → Render means the `__session` cookie never arrives; the Bearer header is mandatory, and `authorized_parties` must be set or verification is loose.
- **`mr-IN` often does not exist** in browser `speechSynthesis`, especially on Windows Chrome. Inspect `getVoices()` at runtime; never assume.
- **Auth errors are `403`, not `401`.** `402` means credits exhausted — surface it in the UI, it will happen.
- **Gutenberg boilerplate**: strip outside `*** START OF THE PROJECT GUTENBERG EBOOK ***` and `*** END`.
- **Do not build on Gutendex** — unreachable from this machine (HTTP 000) while gutenberg.org responds fine. Use `https://www.gutenberg.org/cache/epub/{id}/pg{id}.txt`.
- **Chapter parsing is unreliable** — 6 markers found in a 12-chapter book. Build on pages.
- **Embeddings `dimensions` returns 400.** Slice client-side and renormalise if you ever need smaller vectors.
- **API key from an environment variable only.** The key in this session's transcript should be rotated after the hackathon.

## Verification

1. `curl -H "api-subscription-key: $SARVAM_API_KEY" https://api.sarvam.ai/v2/models` → HTTP 200.
2. Unauthenticated `curl` to a book route → 401; the same call signed in → 200.
3. Import Gutenberg 2680 → assert ~278 pages, first page is not a licence notice.
4. Embed one book → 768-dim vectors in **≤8 requests**, and a query about stoic control retrieves the page containing it.
5. Ask a typed question → answer cites a page whose text actually contains the claim.
6. Ask about a topic not in the book → `not_found`, and **neither the chat model nor TTS was called** (assert on `usage_log`).
7. Record 5 seconds of Hindi → `transcript` non-empty, `language_code` detected.
8. Full voice round trip under ~6 seconds from release to first audio.
9. Ask the same question twice → **exactly one TTS charge** in `usage_log`.
10. Force a 402 → the answer still speaks via the device voice, and a machine with no `mr-IN` falls back to hi-IN rather than failing silently (silent only where the device has nothing but men's voices).
11. Answer a turn-back question wrong on purpose → Prism score drops, memory list does not record it as understood.
12. Sign in as a second user → none of the first user's turns or memory are visible.
13. Reopen the book → `/due` returns the question you got wrong, with no new TTS charge.
14. `usage_log` total for one full turn is within ~20% of ₹1.45. If it is far off, the cost model is wrong and the budget needs redoing.
15. Open the deployed URL on a phone — `page-flip` drops to single-page below 520px and the conversation becomes a sheet.

## Open, and yours

The name. It carries the social track. `Smriti` (स्मृति, memory) sits on the retention
half; `Vaachak` (वाचक, reader) on the reading half; something English like `Margin`
travels further outside India. Settle it before the P12 deploy, not on Dec 30.
