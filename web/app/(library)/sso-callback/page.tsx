"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { HangingCard } from "@/components/auth/card/HangingCard";
import { CardPanel } from "@/components/auth/CardPanel";
import { StatusCard, StepHeading } from "@/components/auth/fields";
import { useAfterAuth } from "@/components/auth/useAfterAuth";

// Google sends the browser back here; Clerk finishes the hand-off and
// decides whether this was a sign-in, a sign-up, or needs more details.
export default function SsoCallbackPage() {
  const router = useRouter();
  const afterAuth = useAfterAuth();
  const [done, setDone] = useState(false);
  return (
    <CardPanel side="right" card={<HangingCard face={{}} />}>
      <StepHeading
        title={done ? "Here is your card" : "Checking your card…"}
        sub={done ? "It opens the library. Your books are waiting inside." : "Finishing your Google sign-in."}
      />
      <StatusCard dot={done}>{done ? "Signed in." : "Connecting your Google account…"}</StatusCard>
      <HandleSSOCallback
        navigateToApp={(auth) => {
          setDone(true);
          return afterAuth(auth);
        }}
        navigateToSignIn={() => router.push("/sign-in")}
        navigateToSignUp={() => router.push("/sign-up")}
      />
    </CardPanel>
  );
}
