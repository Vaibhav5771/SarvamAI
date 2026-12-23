
You are a senior product designer and front-end engineer. Build an interactive, single-file HTML mockup (inline CSS + vanilla JS, Google Fonts allowed, no frameworks) of the **sign-in and sign-up screens** for **Smriti (स्मृति, "memory")**, a reading app. Design it from scratch. Do not imitate Clerk's default widget.

**What the product is.** You read English non-fiction but you think in Hindi or Marathi. Smriti lets you turn the pages of a book, hold a button, and ask it a question out loud in your own language. It answers *only* from the book, lights up the exact sentence it answered from, then turns the question back on you so you remember it. The tone is quiet, literary, trustworthy. It is not a gamified app and not a SaaS dashboard. There are no streaks.

**Layout: editorial split (desktop ≥1024px).**
- **Left ~55%: a "book page" panel** on cream paper. Show a running head and a page number (folio) in muted ink. Show a large serif headline, e.g. *"Ask the book. In your language."* Below it show a short passage from Marcus Aurelius' *Meditations* (public domain) in which **one sentence is highlighted** with a soft amber wash plus a solid amber rule in the left margin. That highlight is the product's signature. Under the passage, a small Devanagari line answers a question, e.g. «यह वाक्य बताता है कि जो हमारे नियंत्रण में नहीं है, उसकी चिंता व्यर्थ है।», with a small teal chip reading "✓ from the book". Keep the panel calm. No illustrations, no stock photos, no gradients.
- **Right ~45%: the form** on a warm near-black shell. Put a "Smriti" wordmark at the top (Literata, with स्मृति beside it in Noto Sans Devanagari). Then: the heading, a **"Continue with Google"** button, an "or" divider, email and password fields, a primary button, and a footer link to switch between sign-in and sign-up. Below the form, set a quiet but prominent secondary button, **"Try the demo account"**, with a caption that says it's for judges and needs no sign-up.
- **520–1024px:** the book panel shrinks to a short band above the form, showing just the headline and the highlighted sentence.
- **<520px:** form only, with a thin paper strip at the top carrying the wordmark and one highlighted sentence.

**Screens and states to include (switch between them with a small floating state picker labelled "Mockup states", so I can review each one):**
1. Sign in (default)
2. Sign up: name (optional), email, password with a strength hint, terms line
3. Verify email: a 6-digit code input (six boxes, paste-friendly, auto-advance), "Resend code" with a 30s countdown, "Use a different email"
4. Forgot password: request link, then a "check your inbox" confirmation
5. Loading: the button shows a spinner, inputs are disabled, the label changes to "Signing in…"
6. Field error ("That password doesn't match this email"): shown inline under the field, in plain words, never shouting
7. Google OAuth in progress
8. Signed in: a brief "Opening your shelf…" transition

Switching between sign-in and sign-up should animate like **turning a page**: a short horizontal slide/fade, 360ms, `cubic-bezier(0.22,1,0.36,1)`. Respect `prefers-reduced-motion` (durations drop to ~1ms).

**Design tokens. Use exactly these, as CSS variables, and no other colours:**
```css
/* shell (dark surfaces) */
--background: oklch(0.16 0.008 70);  --foreground: oklch(0.96 0.005 80);
--card: oklch(0.21 0.010 70);        --muted: oklch(0.26 0.010 70);
--muted-foreground: oklch(0.70 0.008 75);
--primary: oklch(0.92 0.006 80);     --primary-foreground: oklch(0.21 0.010 70);
--border: oklch(1 0 0 / 10%);        --input: oklch(1 0 0 / 15%);
--ring: oklch(0.75 0.010 80);        --radius: 0.625rem;
/* paper (book panel only) */
--paper: oklch(0.96 0.014 85);       --paper-foreground: oklch(0.25 0.015 60);
--paper-muted: oklch(0.55 0.012 65); --paper-border: oklch(0.25 0.015 60 / 12%);
/* citation: the ONLY full-chroma amber */
--citation: oklch(0.80 0.14 78 / 22%); --citation-rule: oklch(0.72 0.15 70);
/* semantic */
--grounded: oklch(0.72 0.11 195);    --grounded-foreground: oklch(0.16 0.008 70);
--withheld: oklch(0.65 0.015 250);   --destructive: oklch(0.704 0.191 22.216);
```
**Colour budget rule (load-bearing):** amber appears **only** on the highlighted sentence. Buttons, links, focus rings and the wordmark use paper/ink neutrals. The primary button is warm near-white with dark text. Teal appears only on the "from the book" chip. Errors use `--destructive` text at small size, never a red-filled box. The highlighted sentence must be the single brightest, most saturated thing on screen.

**Type:** Literata (serif) for the headline, the passage and the wordmark. Geist (fallback Inter) for all UI. Noto Sans Devanagari for Hindi, with line-height 1.75. The passage sits at line-height 1.7 with a max width of about 46ch.

**Quality bar:**
- Accessible: real `<label>`s, visible focus rings (on the paper panel use `--paper-foreground` for the ring), errors linked with `aria-describedby`, ≥4.5:1 contrast for body text, the full flow usable by keyboard alone, `autocomplete` attributes (`email`, `current-password`, `new-password`, `one-time-code`).
- Microcopy is warm and brief. Headings: sign in "Welcome back to your books"; sign up "Start remembering what you read". No exclamation marks.
- Show/hide password toggle, Caps Lock warning, and the Enter key submits.
- No raw colour values outside the `:root` token block.
- It must look like a crafted literary product. Avoid generic SaaS tropes: glassmorphism, purple gradients, floating blobs, 3D illustrations, emoji.

**Output:** one complete HTML file. After it, write a short list of the components and states in the mockup, so the design can be rebuilt in Next.js 16 + Tailwind v4 + shadcn, with Clerk's `useSignIn`/`useSignUp` hooks driving each state (email+password, Google OAuth, email-code verification, password reset).


