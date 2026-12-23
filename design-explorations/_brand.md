# Exploration chrome brand

**Captured**: 2026-12-23

## Detected sources

| Source | Path | Used for |
|---|---|---|
| Design system spec (authoritative) | `docs/specs/0001-design-system/index.md` | colour, type, radius, the whole identity |
| Token file | `web/app/globals.css` | checked, but still the stock shadcn greyscale; the spec supersedes it and has not been implemented yet |
| Product brief | `docs/core.md` | product context only, not a brand input |

The scan reported no design system doc because the spec lives under `docs/specs/` rather than at a conventional `DESIGN.md` path. It was supplied directly. Where the spec and `globals.css` disagree, the spec wins here, which is the reverse of the usual code wins rule: the code is unimplemented scaffold and the spec was ratified today.

## Adaptation choices

The product ships a **dark** shell. Dark chrome is opt in and was not requested, so the brand was translated onto light paper per the skill's light adaptation:

- **Paper** `#fffdf8`, **page** `#f7f3ea`. Warm tinted neutral, matching the brand's temperature rather than a cool grey.
- **Ink** `#16130f`, taken from the spec's `--background: oklch(0.16 0.008 70)`. A dark background token makes good ink.
- **Brand accents** the amber family, darkened to `#9c6c18` and `#6d4a0f` for eyebrow, badges and labels. Full chroma amber fails contrast on light paper, so it appears only at `--brand-300` on dark fills.
- **Accent** the teal family from `--grounded`, on the pick this if blocks and links.
- **Fonts** Literata for display, Geist for body, Noto Sans Devanagari loaded for Indic text inside previews. All three are the spec's own faces.
- **Radius** 10 / 14 / 16px, built around the spec's `--radius: 0.625rem`.

## Note for the implement phase

The full design system, including the token values, the colour budget rule and the voice and grounding state vocabulary, is in `docs/specs/0001-design-system/index.md`. Read it before implementing any variant. The chrome in `_template.html` is **not** the product's look; the product is dark with a paper book panel.

Say "rebrand the explorations" to adjust the chrome.
