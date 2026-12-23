"use client";

import { useSignUp } from "@clerk/nextjs";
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

type StepName = "form" | "verify" | "oauth" | "done";

/** A rough strength hint, not a policy: Clerk enforces the real rules. */
function strength(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: "Use 8 or more characters" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[\d\W]/.test(pw) && pw.length >= 10) score++;
  return { score, label: score <= 1 ? "Short. Add length or variety" : score === 2 ? "Steady" : "Strong" };
}

export function SignUpFlow() {
  const { signUp, errors, fetchStatus } = useSignUp();
  const afterAuth = useAfterAuth();
  const busy = fetchStatus === "fetching";

  const [step, setStep] = useState<StepName>("form");
  const [dir, setDir] = useState<"left" | "right">("right");
  const [name, setName] = useState("");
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
  const pw = strength(password);

  async function finish() {
    go("done");
    await signUp.finalize({ navigate: afterAuth });
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    // The display name rides in unsafeMetadata: it works whether or not
    // first/last name are switched on in this Clerk instance.
    const { error } = await signUp.password({
      emailAddress: email.trim(),
      password,
      ...(name.trim() ? { unsafeMetadata: { displayName: name.trim() } } : {}),
    });
    if (error) return;
    if (signUp.status === "complete") return finish();
    if (signUp.unverifiedFields.includes("email_address")) {
      const sent = await signUp.verifications.sendEmailCode();
      if (!sent.error) go("verify");
      return;
    }
    setNotice("This sign-up needs a step this page doesn't support yet.");
  }

  async function onVerify(e: FormEvent) {
    e.preventDefault();
    const { error } = await signUp.verifications.verifyEmailCode({ code });
    if (!error && signUp.status === "complete") await finish();
  }

  async function onGoogle() {
    go("oauth");
    const { error } = await signUp.sso({
      strategy: "oauth_google",
      redirectUrl: AFTER_AUTH_PATH,
      redirectCallbackUrl: "/sso-callback",
    });
    if (error) {
      go("form", "left");
      setNotice(friendly(error) ?? "Google sign-up didn't start. Try again.");
    }
  }

  function startOver() {
    signUp.reset();
    go("form", "left");
  }

  return (
    <div aria-live="polite">
      {step === "form" && (
        <Step stepKey="form" dir={dir}>
          <StepHeading title="Start remembering what you read" sub="Ask in Hindi, Marathi or English. The book answers." />
          <Button variant="oauth" type="button" onClick={onGoogle} disabled={busy}>
            <GoogleMark />
            Continue with Google
          </Button>
          <Divider />
          <form onSubmit={onCreate} className="flex flex-col gap-4" noValidate>
            <TextField
              label="Name"
              aside={<span className="text-xs text-muted-foreground">Optional</span>}
              type="text"
              autoComplete="name"
              placeholder="Meera Deshmukh"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={busy}
            />
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="meera@example.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              error={friendly(errors.fields.emailAddress)}
            />
            <PasswordField
              label="Password"
              autoComplete="new-password"
              required
              value={password}
              onValue={setPassword}
              disabled={busy}
              error={friendly(errors.fields.password)}
              hint={
                <div className="mt-0.5 flex items-center justify-between gap-3" aria-live="polite">
                  <div aria-hidden className="grid max-w-36 flex-1 grid-cols-3 gap-1">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className={`h-[3px] rounded-sm transition-colors duration-[var(--duration-fast)] ${i < pw.score ? "bg-primary" : "bg-muted"}`}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-muted-foreground">{pw.label}</span>
                </div>
              }
            />
            <p className="text-[0.78rem] leading-normal text-muted-foreground">
              By continuing, you agree to Smriti&apos;s terms and privacy policy.
            </p>
            <ErrorText message={notice ?? globalError} />
            {/* Clerk's bot protection mounts its challenge here when it needs one. */}
            <div id="clerk-captcha" />
            <Button type="submit" busy={busy} busyLabel="Creating your account…">
              Create account
            </Button>
          </form>
          <p className="mt-5 flex flex-wrap items-center justify-between gap-2 text-[0.84rem] text-muted-foreground">
            Already have an account?
            <Link href="/sign-in" className="text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground">
              Sign in
            </Link>
          </p>
          <DemoAccess onSignedIn={() => go("done")} />
        </Step>
      )}

      {step === "verify" && (
        <Step stepKey="verify" dir={dir}>
          <StepHeading
            title="Check your email"
            sub={
              <>
                Enter the 6-digit code sent to <span className="text-foreground">{email}</span>.
              </>
            }
          />
          <form onSubmit={onVerify} className="flex flex-col gap-4" noValidate>
            <OtpInput value={code} onChange={setCode} disabled={busy} error={friendly(errors.fields.code) ?? globalError} />
            <Button type="submit" busy={busy} busyLabel="Verifying…" disabled={code.length < 6}>
              Verify email
            </Button>
            <ResendRow onResend={() => signUp.verifications.sendEmailCode()} onBack={startOver} backLabel="Use a different email" />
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
          <StepHeading title="Opening your shelf…" sub="Your account is ready." />
          <StatusCard dot>Signed in.</StatusCard>
        </Step>
      )}
    </div>
  );
}
