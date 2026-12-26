# 0001. Design system: warm paper tokens and a named state vocabulary

**Date**: 2026-12-23
**Status**: Accepted

## Summary

Every screen in `web/` gets its colour, type, spacing and motion from one place: the CSS variables in `web/app/globals.css`. The look is a single dark theme with a warm paper coloured book panel inside it. Alongside the usual tokens, this spec names the states this product actually lives on, the four voice states and the three grounding states, so they are defined once instead of being invented separately in the mic, the status island and the answer rail. One rule holds it together: no raw colour value appears anywhere outside `globals.css`.

## Decision

**Chosen option**: Option 1: Define the tokens and the state vocabulary, enforce by review

A single dark theme with a paper surface, amber reserved for the cited sentence, a four colour semantic palette, three font families including Devanagari, and a written state vocabulary, all expressed as CSS variables in `globals.css` and documented in `docs/design.md`.

**Implementation skills**: `clerk-custom-ui` (`~/.claude/skills/clerk-custom-ui/`) · `shadcn` (`~/.claude/skills/shadcn/`) · `web-design-guidelines` (`~/.claude/skills/web-design-guidelines/`)

## Standard definition

### The colour budget

Four colours carry meaning. Nothing else does. This is the load bearing rule, because the demo frame only works if exactly one thing is the brightest thing on screen.

| Colour | Means | Appears on |
|---|---|---|
| Amber, full chroma | this is the sentence the answer came from | the citation wash and its margin rule, nowhere else |
| Teal | grounded in the book | the `from_book` chip, and the understood state in the memory list |
| Record red | the mic is live right now | the recording ring only |
| Slate | deliberately withheld, not broken | the `not_found` chip, and the device voice badge on a 402 |

Everything else, buttons included, uses paper and ink neutrals. Primary buttons are a warm near white on the dark shell, which is close to what shadcn already ships, so very little changes.

Two consequences worth stating plainly. The `partial` grounding chip is a deliberately desaturated amber: it is semantically tied to the citation, so it borrows the hue, but it never appears at full chroma and never larger than chip size. And the focus ring is a bright neutral rather than amber or teal, so keyboard focus never competes with either.

### Tokens

All of these live in `web/app/globals.css`. Values are `oklch`, matching what is already there.

**Shell, the dark surfaces**

```css
--background:          oklch(0.16 0.008 70);   /* warm near black, not blue black */
--foreground:          oklch(0.96 0.005 80);
--card:                oklch(0.21 0.010 70);
--card-foreground:     oklch(0.96 0.005 80);
--muted:               oklch(0.26 0.010 70);
--muted-foreground:    oklch(0.70 0.008 75);
--primary:             oklch(0.92 0.006 80);   /* warm near white, dark text on it */
--primary-foreground:  oklch(0.21 0.010 70);
--border:              oklch(1 0 0 / 10%);
--input:               oklch(1 0 0 / 15%);
--ring:                oklch(0.75 0.010 80);   /* neutral, so focus never competes */
--radius:              0.625rem;               /* unchanged from the current file */
```

**Paper, the book panel surface**

The book panel is light inside a dark shell. It is not a light theme, it is its own surface, so it gets its own token pair and never reads from `--background`.

```css
--paper:               oklch(0.96 0.014 85);   /* warm cream, never pure white */
--paper-foreground:    oklch(0.25 0.015 60);   /* warm ink, never pure black */
--paper-muted:         oklch(0.55 0.012 65);   /* folios, page numbers, running heads */
--paper-border:        oklch(0.25 0.015 60 / 12%);
```

**Citation, the money shot**

```css
--citation:            oklch(0.80 0.14 78 / 22%);  /* the wash behind the sentence */
--citation-rule:       oklch(0.72 0.15 70);        /* the solid rule in the margin */
```

**Semantic state**

```css
--grounded:            oklch(0.72 0.11 195);  /* from_book */
--grounded-foreground: oklch(0.16 0.008 70);
--partial:             oklch(0.70 0.09 75);   /* desaturated amber, chip size only */
--partial-foreground:  oklch(0.16 0.008 70);
--withheld:            oklch(0.65 0.015 250); /* not_found, and the 402 device voice badge */
--withheld-foreground: oklch(0.96 0.005 80);
--recording:           oklch(0.63 0.19 22);   /* the mic ring, and only the mic ring */
```

**Typography**

```css
--font-sans:   var(--font-geist-sans);        /* UI chrome, unchanged */
--font-serif:  var(--font-literata);          /* the book page only */
--font-indic:  var(--font-noto-devanagari);   /* all Devanagari, Hindi and Marathi */
--font-mono:   var(--font-geist-mono);        /* unchanged */

--leading-ui:     1.5;
--leading-book:   1.7;    /* long form reading on the paper panel */
--leading-indic:  1.75;   /* matras and the shirorekha need the extra room */

--container-book:        64ch;   /* the reading column at the two rail layout */
--container-book-narrow: 46ch;   /* below the xs breakpoint, single page */
```

`--leading-*` and `--container-*` are real Tailwind v4 theme namespaces, so these produce `leading-book` and `max-w-book` directly once mapped.

Literata is the serif. It was drawn for long form reading on screen, it is a variable font on Google Fonts, and its warmth suits the paper tone. Source Serif 4 is the runner up and would also do the job.

**Motion**

```css
--duration-fast: 120ms;   /* chips, hovers, focus */
--duration-base: 200ms;   /* the citation wash, panel transitions */
--duration-slow: 360ms;   /* the page flip */
--ease-reader: cubic-bezier(0.22, 1, 0.36, 1);
```

The easing is named `--ease-reader`, not `--ease-out`, because `--ease-*` is a live Tailwind namespace and `ease-out` already exists; reusing the name would silently redefine a built in utility across the whole project. Durations have no v4 namespace, so they are used through `duration-[var(--duration-base)]`.

Under `prefers-reduced-motion: reduce`, every duration drops to `1ms` with one exception: the recording ring. That ring is the only confirmation the mic is actually live during a push to talk hold, so instead of disappearing it degrades to a static `--recording` fill plus its text label.

**Breakpoints**

```css
--breakpoint-xs: 32.5rem;   /* 520px, the single page book break from docs/core.md */
```

Tailwind's `lg` already sits at 1024px, which is the other break `docs/core.md` names, so it is used as shipped. Only the 520px break is custom.

**Exposing them as utilities**

A `:root` variable does not create a Tailwind utility on its own. Each new token needs a matching entry in the existing `@theme inline` block, which is where the file already maps every shadcn token. Without this, `bg-citation` and `font-indic` silently do nothing.

```css
@theme inline {
  /* ... the existing shadcn mappings stay as they are ... */

  --color-paper:                var(--paper);
  --color-paper-foreground:     var(--paper-foreground);
  --color-paper-muted:          var(--paper-muted);
  --color-paper-border:         var(--paper-border);

  --color-citation:             var(--citation);
  --color-citation-rule:        var(--citation-rule);

  --color-grounded:             var(--grounded);
  --color-grounded-foreground:  var(--grounded-foreground);
  --color-partial:              var(--partial);
  --color-partial-foreground:   var(--partial-foreground);
  --color-withheld:             var(--withheld);
  --color-withheld-foreground:  var(--withheld-foreground);
  --color-recording:            var(--recording);

  --font-serif:                 var(--font-literata);
  --font-indic:                 var(--font-noto-devanagari);

  --leading-ui:                 1.5;
  --leading-book:               1.7;
  --leading-indic:              1.75;

  --container-book:             64ch;
  --container-book-narrow:      46ch;

  --ease-reader:                cubic-bezier(0.22, 1, 0.36, 1);

  --breakpoint-xs:              32.5rem;
}
```

Durations are the one group with no v4 namespace, so they stay as `:root` variables and are used through `duration-[var(--duration-base)]`.

### The state vocabulary

This is the part that is not a CSS value, and the reason this spec exists rather than a bare token file.

**Voice, four states on one element.** The mic is the only thing that shows voice state. There is no second indicator, because during a push to talk hold the user's attention and finger are both already on the mic. Every state carries a text label beneath it so the interface reads with the sound off and satisfies the colour alone rule.

| State | Form | Colour | Label |
|---|---|---|---|
| `idle` | outline ring, static | `--muted-foreground` | hold to ask |
| `recording` | ring scales with input level | `--recording` | listening |
| `thinking` | indeterminate sweep | `--muted-foreground` | reading the book |
| `speaking` | waveform | `--foreground` | answering |

`thinking` and `speaking` share a form family and are told apart by shape, not colour. That is deliberate: it keeps the four meaning colours intact.

**Grounding, three states.** Rendered as a chip on the answer, always colour plus text, never colour alone.

| State | Token | Chip text | Icon |
|---|---|---|---|
| `from_book` | `--grounded` | from the book | check |
| `partial` | `--partial` | partly supported | half circle |
| `not_found` | `--withheld` | not in this book | shield |

`not_found` is never red and never styled as an error. It is the refusal gate working, which is a feature being demonstrated, not a failure being reported.

**Degraded voice.** When TTS falls back to the device engine on a 402, a quiet `--withheld` badge reads `device voice`. Same family as `not_found`, for the same reason: it is a deliberate degradation, not a crash.

**The citation.** A `--citation` wash behind the exact sentence, plus a solid `--citation-rule` in the page margin beside it. The margin rule is not decoration: it is what keeps the citation findable when the sentence wraps across lines or sits partly below the fold.

### Canonical pattern

```tsx
// Right: every value comes from a token, and state carries a label.
<span className="bg-citation border-l-2 border-citation-rule">{sentence}</span>

<Chip className="bg-grounded text-grounded-foreground">
  <CheckIcon aria-hidden /> from the book
</Chip>

<article className="bg-paper text-paper-foreground font-serif leading-book max-w-book">

<p lang="hi" className="font-indic leading-indic">{answer}</p>

// Wrong: a raw value, and state signalled by colour alone.
<span className="bg-[#f2b33d]/20">{sentence}</span>
<Chip className="bg-green-500" />
```

### Replaces

- Hardcoded hex literals and arbitrary Tailwind values such as `bg-[#0b1026]`, `#f2b33d` and inline `rgba(...)`. All ten occurrences sat in `web/components/arcade-background.tsx`, which nothing imported. That file was deleted on 2026-12-23, so `web/` now holds zero raw colour values and this standard starts from a clean tree.
- The stock greyscale shadcn token values currently in `globals.css`, which carry zero chroma and no brand.
- Clerk's default visual language on `<SignIn>`, `<SignUp>`, `<SignInButton>` and `<UserButton>`, replaced by the `appearance` prop bound to these variables over the dark `baseTheme`.
- Any KokonutUI component's own colours and radii, which are converted onto these tokens in the same commit the component lands in.

### Enforcement

Review convention, the weakest mechanism, chosen knowingly. The rule is one line and mechanically checkable by eye or by a grep:

> No hex, no `oklch(...)`, no `rgba(...)` and no arbitrary Tailwind colour value such as `bg-[#...]` appears in any file outside `web/app/globals.css`.

`docs/design.md` carries this rule, the colour budget table and the state vocabulary, which are the parts that are semantics rather than CSS values and so have nowhere else to live.

An eslint rule that fails the build was considered and deliberately not taken, because a six day sprint is exactly when a linter arguing over a legitimate one off costs more than the drift it prevents. The grep is in Follow-up as the cheap substitute.

### Rollout

Immediately, and inside P1 rather than after it. P1 already touches `globals.css` and `layout.tsx` for the scaffold, so the tokens, the two font loads and the Clerk `appearance` binding land in that same pass. There is no existing UI to migrate: the only file holding raw values has already been deleted, so nothing is grandfathered in and no violation is tracked as debt.

The ordering is the point. P4 builds the reader core and P6 and P7 build the voice states. Any token landing after P4 is a retrofit across exactly the components that matter most.

### Exceptions

- `--citation` is the single token allowed to carry full chroma amber. No other element may.
- The `partial` chip is the one place an amber hue appears outside the citation, desaturated and at chip size only.
- The library scene behind the sign-in and sign-up pages (`web/features/library3d`) has warm lit windows and a golden sky. It is a picture, not interface, and no citation appears on those pages, so the two never compete. The form there sits on `.glass-card`, which lightens `--muted-foreground`, `--destructive` and the borders to stay readable over it. Added 2026-12-26.
- The same holds for the lobby, where a signed-in reader stands at `/library`: the lit signs, lamps and highlighted cabinet are part of the picture. Its controls are neutral pills on `--background`, and no citation appears there.
- Inside the book panel, the focus ring uses `--paper-foreground` rather than `--ring`, because a bright neutral ring is invisible on a light surface.
- The `--chart-1` through `--chart-5` tokens stay as shipped and unused. This product renders no charts, and removing them risks breaking a shadcn component that references them.

## Consequences

**Positive**:

- One place to change the look, and one place to read it from, so `/develop` never has to invent a colour or guess what a thinking state looks like.
- The demo frame works by construction: with amber spent on nothing else, the lit citation is the brightest thing on screen without anyone having to tune it later.
- Devanagari renders correctly on the demo machine instead of falling through to Nirmala UI, which is the axis the submission leads with.
- The refusal gate reads as a deliberate feature rather than an error, which is what makes it demonstrable on camera.
- Red stays available for the recording ring precisely because it was not spent on `not_found`.

**Negative / tradeoffs**:

- The product has no visibly branded chrome. Buttons and the header are neutral, so at a glance in a still frame the app looks restrained rather than designed. This is the direct cost of reserving amber, and it is the right trade only because the book is the subject.
- Review enforcement will be broken at least once on a tired day. There is no build gate catching it.
- Shipping one theme means a reader who wants a light interface has no option. Acceptable for a demo, a real gap for a real product.
- Two extra webfont families cost render weight on first load, which matters on the P11 phone check.
- `thinking` and `speaking` are distinguished by motion form alone, so under `prefers-reduced-motion` they are told apart only by their text labels.

**Neutral**:

- The dark values already in `globals.css` stay in their `.dark` block and the light block is left intact; `<html>` simply carries `className="dark"`. Nothing is deleted, so a light theme stays available later for the cost of removing one attribute.
- Clerk themeing is roughly an hour against the `appearance` prop, and the `clerk-custom-ui` skill covers it.
- `docs/design.md` is a new file to keep current.

## Follow-up

- [ ] Add a `check:tokens` grep script to `web/package.json` that fails on a raw colour value outside `globals.css`. Cheap substitute for the lint rule that was deliberately skipped.
- [x] Delete `web/components/arcade-background.tsx`. Done 2026-12-23: unused, held all ten raw colour values, and its pixel art CRT aesthetic was a different product's identity.
- [ ] Contrast check `--citation` over `--paper` at body size, and `--partial` at chip size. These are the two most likely AA failures and the two most looked at elements.
- [ ] Update `web/app/layout.tsx` metadata, which still reads `Create Next App`.
- [ ] Settle the product name before P12, per the open question in `docs/core.md`. The wordmark is the one place a brand colour could return without touching the amber budget.
- [ ] No root `AGENTS.md` exists. The styling conventions in this spec apply to every file in `web/` and belong at root level once one is created.
- [ ] `clerk-custom-ui`, `shadcn` and `web-design-guidelines` are installed and shaped this design, but are not referenced in any `AGENTS.md`. They are project wide for this workspace and belong in root `AGENTS.md` once it exists.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).
