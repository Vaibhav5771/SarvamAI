"use client";

import { useSignIn } from "@clerk/nextjs";
import { useState } from "react";

import { Button, ErrorText } from "./fields";
import { useAfterAuth } from "./useAfterAuth";

const DEMO_EMAIL = process.env.NEXT_PUBLIC_DEMO_EMAIL;
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD;

// Clerk dev instances accept this fixed code for any `+clerk_test` address,
// which is what lets a judge clear the new-device check with no inbox.
// See docs/demo-account.md.
const CLERK_TEST_CODE = "424242";

/** One click into the seeded demo account. Hidden unless both env vars are set. */
export function DemoAccess({ onSignedIn }: { onSignedIn: () => void }) {
  const { signIn } = useSignIn();
  const afterAuth = useAfterAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!DEMO_EMAIL || !DEMO_PASSWORD) return null;

  async function enter() {
    if (!DEMO_EMAIL || !DEMO_PASSWORD) return;
    setBusy(true);
    setError(null);
    signIn.reset();

    let { error } = await signIn.password({ emailAddress: DEMO_EMAIL, password: DEMO_PASSWORD });
    const needsCode = signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor";
    if (!error && needsCode && DEMO_EMAIL.includes("+clerk_test")) {
      ({ error } = await signIn.mfa.sendEmailCode());
      if (!error) ({ error } = await signIn.mfa.verifyEmailCode({ code: CLERK_TEST_CODE }));
    }

    if (error || signIn.status !== "complete") {
      setError("The demo account isn't available right now. Sign in or create an account instead.");
      setBusy(false);
      return;
    }
    onSignedIn();
    await signIn.finalize({ navigate: afterAuth });
  }

  return (
    <div className="mt-8 flex flex-col gap-2 border-t border-border pt-6">
      <Button variant="quiet" type="button" onClick={enter} busy={busy} busyLabel="Opening the demo shelf…">
        Try the demo account
      </Button>
      <p className="text-center text-[0.78rem] leading-snug text-muted-foreground">
        For judges: opens a pre-loaded shelf, no sign-up needed.
      </p>
      <ErrorText message={error} />
    </div>
  );
}
