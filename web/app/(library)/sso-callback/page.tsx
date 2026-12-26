"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

import { HangingCard } from "@/components/auth/card/HangingCard";
import { CardPanel } from "@/components/auth/CardPanel";
import { StatusCard, StepHeading } from "@/components/auth/fields";
import { useAfterAuth } from "@/components/auth/useAfterAuth";

// Google sends the browser back here; Clerk finishes the hand-off and
// decides whether this was a sign-in, a sign-up, or needs more details.
export default function SsoCallbackPage() {
  const router = useRouter();
  const afterAuth = useAfterAuth();
  return (
    <CardPanel side="right" card={<HangingCard face={{}} />}>
      <StepHeading title="Checking your card…" sub="Finishing your Google sign-in." />
      <StatusCard>Connecting your Google account…</StatusCard>
      <HandleSSOCallback
        navigateToApp={afterAuth}
        navigateToSignIn={() => router.push("/sign-in")}
        navigateToSignUp={() => router.push("/sign-up")}
      />
    </CardPanel>
  );
}
