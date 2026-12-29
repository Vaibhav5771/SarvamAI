"use client";

import { HandleSSOCallback, useAuth, useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { HangingCard } from "@/components/auth/card/HangingCard";
import { CardPanel } from "@/components/auth/CardPanel";
import { StatusCard, StepHeading } from "@/components/auth/fields";
import { useAfterAuth } from "@/components/auth/useAfterAuth";

// Google sends the browser back here; Clerk finishes the hand-off and
// decides whether this was a sign-in, a sign-up, or needs more details.
export default function SsoCallbackPage() {
  const router = useRouter();
  const afterAuth = useAfterAuth();
  const clerk = useClerk();
  const { isLoaded, isSignedIn } = useAuth();
  // As Google sends them back: an account that needs nothing more is signed in already, and
  // HandleSSOCallback has nothing to finish for it. Decided once, as it signs readers in too.
  const [arrivedSignedIn, setArrivedSignedIn] = useState<boolean | null>(null);
  if (isLoaded && arrivedSignedIn === null) setArrivedSignedIn(!!isSignedIn);
  const walked = useRef(false);
  useEffect(() => {
    if (!arrivedSignedIn || !clerk.session || walked.current) return;
    walked.current = true;
    void afterAuth({ session: clerk.session, decorateUrl: (url) => url });
  }, [arrivedSignedIn, clerk, afterAuth]);
  const [finished, setDone] = useState(false);
  const done = finished || !!arrivedSignedIn;
  return (
    <CardPanel side="right" card={<HangingCard face={{}} />}>
      <StepHeading
        title={done ? "Here is your card" : "Checking your card…"}
        sub={done ? "It opens the library. Your books are waiting inside." : "Finishing your Google sign-in."}
      />
      <StatusCard dot={done}>{done ? "Signed in." : "Connecting your Google account…"}</StatusCard>
      {arrivedSignedIn === false && (
        <HandleSSOCallback
          navigateToApp={(auth) => {
            setDone(true);
            return afterAuth(auth);
          }}
          navigateToSignIn={() => router.push("/sign-in")}
          navigateToSignUp={() => router.push("/sign-up")}
        />
      )}
    </CardPanel>
  );
}
