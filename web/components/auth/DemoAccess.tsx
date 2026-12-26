"use client";

import { useSignIn } from "@clerk/nextjs";
import { useImperativeHandle, useLayoutEffect, useState, type Ref } from "react";

import { Button, ErrorText, StatusCard, StepHeading, TextLink } from "./fields";
import { DEMO_EMAIL, DEMO_PASSWORD } from "./guest";
import type { Taking } from "./SignInFlow";
import { useAfterAuth } from "./useAfterAuth";

// Clerk dev instances accept this fixed code for any `+clerk_test` address,
// which is what lets a judge clear the new-device check with no inbox.
// See docs/demo-account.md.
const CLERK_TEST_CODE = "424242";

/** Taking the guest card: one click into the seeded demo account. */
export function DemoAccess({ ref, onBack }: { ref?: Ref<Taking>; onBack: () => void }) {
  const { signIn } = useSignIn();
  const afterAuth = useAfterAuth();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Next keeps this page, hidden, after the reader moves on.
  useLayoutEffect(
    () => () => {
      setBusy(false);
      setDone(false);
    },
    [],
  );

  async function enter() {
    if (!DEMO_EMAIL || !DEMO_PASSWORD || busy) return;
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
      setError("The demo account isn't available right now. Log in or get a card instead.");
      setBusy(false);
      return;
    }
    setDone(true);
    const finished = await signIn.finalize({ navigate: afterAuth });
    if (finished.error) {
      setError("The demo account isn't available right now. Log in or get a card instead.");
      setDone(false);
      setBusy(false);
    }
  }
  useImperativeHandle(ref, () => ({ take: () => void enter() }));

  if (done)
    return (
      <>
        <StepHeading title="Here is your card" sub="It opens the library. Walk straight in." />
        <StatusCard dot>Signed in.</StatusCard>
      </>
    );

  return (
    <div className="animate-page-in-right">
      <StepHeading title="The guest card" sub="For judges and visitors: walk straight into the library. No password needed." />
      <div className="flex flex-col gap-4">
        <ErrorText message={error} />
        <Button type="button" onClick={enter} busy={busy} busyLabel="Checking the card…">
          Take the guest card
        </Button>
      </div>
      <p className="mt-5 text-center text-[0.84rem]">
        <TextLink onClick={onBack} disabled={busy}>
          Choose another card
        </TextLink>
      </p>
    </div>
  );
}
