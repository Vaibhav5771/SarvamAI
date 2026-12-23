"use client";

import { useSignIn } from "@clerk/nextjs";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { DemoAccess } from "./DemoAccess";
import {
  Button,
  Divider,
  ErrorText,
  GoogleMark,
  OtpInput,
  PasswordField,
  ResendRow,
  StatusCard,
  Step,
  StepHeading,
  TextField,
  TextLink,
  friendly,
} from "./fields";
import { AFTER_AUTH_PATH, useAfterAuth } from "./useAfterAuth";

type StepName = "form" | "trust" | "forgot" | "reset" | "oauth" | "done";

export function SignInFlow() {
  const { signIn, errors, fetchStatus } = useSignIn();
  const afterAuth = useAfterAuth();
  const busy = fetchStatus === "fetching";

  const [step, setStep] = useState<StepName>("form");
  const [dir, setDir] = useState<"left" | "right">("right");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const go = (next: StepName, d: "left" | "right" = "right") => {
    setDir(d);
    setStep(next);
    setCode("");
    setNotice(null);
  };

  const globalError = errors.global?.[0] ? friendly(errors.global[0]) : null;

  async function finish() {
    go("done");
    await signIn.finalize({ navigate: afterAuth });
  }

  /** After the password: done, or Clerk wants a code for this new device. */
  async function continueAfterFirstFactor() {
    if (signIn.status === "complete") return finish();
    if (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") {
      const emailFactor = signIn.supportedSecondFactors.some((f) => f.strategy === "email_code");
      if (emailFactor) {
        const { error } = await signIn.mfa.sendEmailCode();
        if (!error) go("trust");
        return;
      }
    }
    setNotice("This account needs a sign-in step this page doesn't support yet.");
  }

  async function onPassword(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    const { error } = await signIn.password({ emailAddress: email.trim(), password });
    if (!error) await continueAfterFirstFactor();
  }

  async function onTrustCode(e: FormEvent) {
    e.preventDefault();
    const { error } = await signIn.mfa.verifyEmailCode({ code });
    if (!error && signIn.status === "complete") await finish();
  }

  async function onForgot(e: FormEvent) {
    e.preventDefault();
    const { error } = await signIn.create({ identifier: email.trim() });
    if (error) return;
    const sent = await signIn.resetPasswordEmailCode.sendCode();
    if (!sent.error) go("reset");
  }

  async function onReset(e: FormEvent) {
    e.preventDefault();
    if (signIn.status !== "needs_new_password") {
      const { error } = await signIn.resetPasswordEmailCode.verifyCode({ code });
      if (error) return;
    }
    const { error } = await signIn.resetPasswordEmailCode.submitPassword({ password });
    if (!error && signIn.status === "complete") await finish();
  }

  async function onGoogle() {
    go("oauth");
    const { error } = await signIn.sso({
      strategy: "oauth_google",
      redirectUrl: AFTER_AUTH_PATH,
      redirectCallbackUrl: "/sso-callback",
    });
    if (error) {
      go("form", "left");
      setNotice(friendly(error) ?? "Google sign-in didn't start. Try again.");
    }
  }

  function startOver() {
    signIn.reset();
    go("form", "left");
  }

  return (
    <div aria-live="polite">
      {step === "form" && (
        <Step stepKey="form" dir={dir}>
          <StepHeading title="Welcome back to your books" sub="Return to your shelf and pick up where you paused." />
          <Button variant="oauth" type="button" onClick={onGoogle} disabled={busy}>
            <GoogleMark />
            Continue with Google
          </Button>
          <Divider />
          <form onSubmit={onPassword} className="flex flex-col gap-4" noValidate>
            <TextField
              label="Email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="reader@example.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              error={friendly(errors.fields.identifier)}
            />
            <PasswordField
              label="Password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onValue={setPassword}
              disabled={busy}
              error={friendly(errors.fields.password)}
              aside={
                <TextLink onClick={() => go("forgot")} disabled={busy} className="text-[0.8125rem]">
                  Forgot password
                </TextLink>
              }
            />
            <ErrorText message={notice ?? globalError} />
            <Button type="submit" busy={busy} busyLabel="Signing in…">
              Sign in
            </Button>
          </form>
          <p className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[0.84rem] text-muted-foreground">
            New to Smriti?
            <Link href="/sign-up" className="text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground">
              Create an account
            </Link>
          </p>
          <DemoAccess onSignedIn={() => go("done")} />
        </Step>
      )}

      {step === "trust" && (
        <Step stepKey="trust" dir={dir}>
          <StepHeading
            title="Check your email"
            sub={
              <>
                This is a new device, so we sent a 6-digit code to <span className="text-foreground">{email}</span>.
              </>
            }
          />
          <form onSubmit={onTrustCode} className="flex flex-col gap-4" noValidate>
            <OtpInput value={code} onChange={setCode} disabled={busy} error={friendly(errors.fields.code) ?? globalError} />
            <Button type="submit" busy={busy} busyLabel="Checking…" disabled={code.length < 6}>
              Continue
            </Button>
            <ResendRow onResend={() => signIn.mfa.sendEmailCode()} onBack={startOver} backLabel="Use a different email" />
          </form>
        </Step>
      )}

      {step === "forgot" && (
        <Step stepKey="forgot" dir={dir}>
          <StepHeading title="Reset your password" sub="We'll email you a code to set a new one." />
          <form onSubmit={onForgot} className="flex flex-col gap-4" noValidate>
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="reader@example.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              error={friendly(errors.fields.identifier) ?? globalError}
            />
            <Button type="submit" busy={busy} busyLabel="Sending…">
              Send reset code
            </Button>
          </form>
          <p className="mt-5 text-[0.84rem]">
            <TextLink onClick={startOver}>Back to sign in</TextLink>
          </p>
        </Step>
      )}

      {step === "reset" && (
        <Step stepKey="reset" dir={dir}>
          <StepHeading
            title="Check your inbox"
            sub={
              <>
                If an account matches <span className="text-foreground">{email}</span>, a code is on its way.
              </>
            }
          />
          <form onSubmit={onReset} className="flex flex-col gap-4" noValidate>
            <OtpInput value={code} onChange={setCode} disabled={busy} error={friendly(errors.fields.code)} label="Reset code" />
            <PasswordField
              label="New password"
              autoComplete="new-password"
              required
              value={password}
              onValue={setPassword}
              disabled={busy}
              error={friendly(errors.fields.password) ?? globalError}
            />
            <Button type="submit" busy={busy} busyLabel="Saving…" disabled={code.length < 6 || !password}>
              Set new password
            </Button>
            <ResendRow onResend={() => signIn.resetPasswordEmailCode.sendCode()} onBack={startOver} backLabel="Back to sign in" />
          </form>
        </Step>
      )}

      {step === "oauth" && (
        <Step stepKey="oauth" dir={dir}>
          <StepHeading title="Continuing with Google" sub="Finish in the Google window, then you'll come back here." />
          <StatusCard>Connecting your Google account…</StatusCard>
          <p className="mt-5 text-[0.84rem]">
            <TextLink onClick={startOver}>Cancel and return</TextLink>
          </p>
        </Step>
      )}

      {step === "done" && (
        <Step stepKey="done" dir={dir}>
          <StepHeading title="Opening your shelf…" sub="Bringing back your books and what you've asked them." />
          <StatusCard dot>Signed in.</StatusCard>
        </Step>
      )}
    </div>
  );
}

