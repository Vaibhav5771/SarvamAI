# 0001. Design system: rationale

Reasoning and options behind [index.md](index.md). `/develop` does not need this file.

## Context

> ⚠️ Premise note: the value of this decision is almost entirely a function of when it lands. P4 builds the reader core and P6 and P7 build the voice and scoring states, which are exactly the surfaces that consume these tokens. A design system written now and applied in P1 costs a few hours and saves a retrofit; the same system applied after P4 is a sweep across the components that matter most, on the days with the least slack. If this slips past P4, the right move is to drop it rather than retrofit it. The scope was chosen to fit inside P1 for that reason, and the heavier variant with a gallery route was rejected on the same ground.

`web/` is a Next.js 16 scaffold with Clerk wired and almost nothing built. Its token layer is the stock shadcn `neutral` set: pure greyscale, zero chroma, light and dark blocks both present, and nothing consuming them beyond `border-border`, `bg-background` and `text-foreground` in the base layer. There is no brand, no reading typography, and no record of what any application state should look like.

Three forces make that a problem rather than a detail.

The product has load bearing visual states that appear in more than one place. `grounding` is one of `from_book`, `partial` or `not_found` and renders on every answer. The voice loop is half duplex push to talk with four states. Both show up in the mic, the conversation rail and, for grounding, the history rail. A state with no definition gets invented by whichever component is built first, and the other two then disagree with it. That inconsistency is cheap to prevent and expensive to find on day six.

The submission is judged from a demo video, and the single most important frame is the cited sentence lighting up on the page. Whether that frame works is a colour budget question, not a component question: if several things on screen are bright and warm, the eye has nowhere to go. That budget has to be decided once, globally, before any component spends from it.

Decisions 2 and 7 in `docs/core.md` put Hindi and Marathi into the answer, the turn back, the verdict and the memory list, so Devanagari is primary interface text. Geist, the font the scaffold loads, has no Devanagari glyphs at all. Today that text falls through to whatever the demo machine provides, which on Windows Chrome is Nirmala UI, and Marathi conjuncts are where that degrades visibly. This is the exact axis the submission leads with.

Three further constraints shape what is affordable. The budget is forty hours solo across six days with a published cut line, so anything that cannot be finished inside the P1 scaffold pass is too expensive. Two component sources are already wired, shadcn on the `radix-nova` style and the `@kokonutui` registry, and KokonutUI components ship their own colours and radii, so a rule is needed for what happens when one lands. And decision 12 puts a full Clerk login wall in front of everything, which means a third party component owns the first screen a judge sees.

There is no root `AGENTS.md` and no `docs/scope/`, so nothing in the repo currently records a frontend convention of any kind.

## Options considered

### Option 1: Tokens plus a state vocabulary, enforced by review

Define the colour, type, spacing and motion tokens in `globals.css`, and additionally write down the four voice states and three grounding states as a named vocabulary in `docs/design.md`. Hold it with a one line review rule that bans raw colour values outside `globals.css`.

**Pros**:

- Covers the part that is semantics rather than CSS values, which is where the real inconsistency risk sits in this specific product.
- Fits inside the P1 scaffold pass, so it lands before the components that consume it.
- The review rule is a single grep, so it is checkable without any setup.

**Cons**:

- Review is the weakest enforcement available. It will be broken at least once.
- Writing the state vocabulary costs a few hours that buy nothing visible on day one.
- A vocabulary written before the components exist can turn out slightly wrong in contact with them.

### Option 2: Tokens only, enforced by an eslint rule

Define only the CSS variables, skip the state vocabulary, and add a lint rule that fails the build on an arbitrary colour value.

**Pros**:

- Fastest to write, roughly two hours, and the enforcement is real rather than remembered.
- A build gate survives a tired day five in a way a convention does not.
- Nothing can drift out of date, because there is no prose document to maintain.

**Cons**:

- Leaves the actual risk unaddressed. The states are semantics, not values, so a lint rule cannot see them and a token file has nowhere to put them.
- Lint setup competes for the same P1 hours, and a rule that fights a legitimate one off mid sprint costs more than the drift it prevents.
- The first component needing a thinking state still invents one, and it passes the lint.

### Option 3: Full system plus a `/design` gallery route

Everything in Option 1, plus a route rendering every token and every component state on one page.

**Pros**:

- Drift becomes visible instantly instead of being discovered in a screenshot.
- Good raw material for the Post More Online track, which `docs/core.md` already plans to enter.
- Forces every state to be built once in isolation, which usually catches gaps early.

**Cons**:

- Costs most of a day that is not in the budget, and it is a day spent on a surface no judge will open.
- The gallery needs maintaining as components change, or it quietly becomes a lie.
- It competes directly with P7, the phase `docs/core.md` explicitly says to protect.

## Rationale

Option 1 was chosen because the specific failure this project faces is a semantic one, not a values one. A token file prevents two components using slightly different greys. It does not prevent the mic and the history rail disagreeing about what `not_found` looks like, and that second failure is the one this product is actually exposed to, because grounding and voice state each render in three separate places. Option 2 is the better engineering answer to a problem this codebase does not have.

The enforcement choice follows from the constraint rather than from principle. Review is genuinely the weakest mechanism and under normal conditions a lint rule would be correct. Two things change the maths here. The tree is now clean, zero raw colour values across `web/`, so there is no existing debt for a rule to catch and nothing is being grandfathered in. And the sprint is six days with a cut line, which is precisely the condition under which a linter blocking a legitimate exception at eleven at night costs more than the drift it was bought to prevent. The grep script in Follow-up gets most of the benefit for none of the argument.

Reserving amber for the citation alone is the sharpest constraint in the spec and the one most likely to feel wrong while building, because it leaves the chrome deliberately plain. It is worth it because the colour budget is what makes the demo frame work without later tuning, and because spending amber on buttons would mean finding a second highlight colour for the citation that reads as well on a dark shell, which is a harder problem than accepting neutral buttons. The same discipline is what left red free for the recording ring: red was not spent on `not_found`, because styling a working refusal gate as an error would undercut the feature it demonstrates, and that refusal is one of the two things `docs/core.md` says never to cut.

The timing argument in the premise note is the one to revisit if the schedule slips. This decision is cheap only while it stays inside P1.
