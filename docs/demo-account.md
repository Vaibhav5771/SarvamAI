# Seeded demo account

For judges: the login wall (P2) shouldn't block evaluation. Sign in with:

- **Email:** `demo+clerk_test@example.com`
- **Password:** `WYGN6eys7jk9XEjRDjFv`

Created via `clerk users create` on the `Sarvam_AI` Clerk application
(development instance). The `+clerk_test` suffix matters: Clerk's dev
instance only accepts the fixed `424242` code for email addresses using
that convention. Without it, "new device" sign-in asks for a real emailed
code — and `@example.com` isn't a real inbox, so a judge would be stranded
at that exact step. Verified end-to-end with a real browser sign-in.

Carry these into the final submission notes/README (P12).
