"use client";

import { useSignUp } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import Link from "next/link";
import { useLayoutEffect, useState, type FormEvent } from "react";

import { MoreLanguages } from "@/components/MoreLanguages";
import { idOf, languageOf, MAIN, tagOf } from "@/lib/languages";

import type { CardFace } from "./card/cardFace";
import {
  Button,
  Divider,
  ErrorText,
  GoogleMark,
  KeepCard,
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
import { useAfterAuth } from "./useAfterAuth";

type StepName = "form" | "details" | "verify" | "oauth" | "done";

/** A rough strength hint, not a policy: Clerk enforces the real rules. */
function strength(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: "Use 8 or more characters" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[\d\W]/.test(pw) && pw.length >= 10) score++;
  return { score, label: score <= 1 ? "Short. Add length or variety" : score === 2 ? "Steady" : "Strong" };
}

/** What the reader has written so far. The page holds it, so the hanging card can show it. */
export type Draft = Pick<CardFace, "name" | "email" | "language">;

export function SignUpFlow({ draft, onDraft }: { draft: Draft; onDraft: (d: Draft) => void }) {
  const { signUp, errors, fetchStatus } = useSignUp();
  const afterAuth = useAfterAuth();
  const busy = fetchStatus === "fetching";

  const [step, setStep] = useState<StepName>("form");
  const [dir, setDir] = useState<"left" | "right">("right");
  const { name = "", email = "", language } = draft;
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  // Next keeps this page, hidden, after the reader moves on. Come back to an empty form.
  useLayoutEffect(
    () => () => {
      setStep("form");
      setPassword("");
      setCode("");
    },
    [],
  );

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
    const { error } = await signUp.finalize({ navigate: afterAuth });
    if (error) {
      go("form", "left");
      setNotice(friendly(error));
    }
  }

  function onEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const field = e.currentTarget.elements.namedItem("email") as HTMLInputElement;
    if (!email.trim() || !field.validity.valid) {
      setNotice("Enter your email address, like meera@example.com.");
      field.focus();
      return;
    }
    go("details");
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    const profile = { ...(name.trim() && { displayName: name.trim() }), ...(language && { language }) };
    // The display name rides in unsafeMetadata: it works whether or not
    // first/last name are switched on in this Clerk instance.
    const { error } = await signUp.password({
      emailAddress: email.trim(),
      password,
      ...(Object.keys(profile).length ? { unsafeMetadata: profile } : {}),
    });
    if (error) {
      // Clerk marks which field it minded; the email is one step back.
      if (isClerkAPIResponseError(error) && error.errors.some((x) => x.meta?.paramName === "email_address")) go("form", "left");
      return;
    }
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
      // Both ways lead there: that page hands over the card and walks them in.
      redirectUrl: "/sso-callback",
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
          <StepHeading title="Welcome to Smriti" sub="Get your library card to continue" />
          <p className="-mt-2 mb-7 text-center text-[0.84rem]">
            Already have a card?{" "}
            <Link href="/sign-in" className="font-medium underline decoration-border underline-offset-[3px] hover:decoration-foreground">
              Log in
            </Link>
          </p>
          <Button variant="oauth" type="button" onClick={onGoogle} disabled={busy}>
            <GoogleMark />
            Continue with Google
          </Button>
          <Divider />
          <form onSubmit={onEmail} className="flex flex-col gap-4" noValidate>
            <TextField
              label="Email"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="Enter your email address"
              required
              value={email}
              onChange={(e) => onDraft({ ...draft, email: e.target.value })}
              disabled={busy}
              error={notice ?? friendly(errors.fields.emailAddress) ?? globalError}
            />
            <Button type="submit" disabled={busy}>
              Continue with Email
            </Button>
          </form>
        </Step>
      )}

      {step === "details" && (
        <Step stepKey="details" dir={dir}>
          <StepHeading title="Fill in your card" sub="Ask in any of eleven languages. The book answers." />
          <form onSubmit={onCreate} className="flex flex-col gap-4" noValidate>
            {/* Tells password managers whose password this is. */}
            <input type="email" name="email" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden className="sr-only" />
            <TextField
              label="Name"
              aside={<span className="text-xs text-muted-foreground">Optional</span>}
              type="text"
              autoComplete="name"
              placeholder="Meera Deshmukh"
              maxLength={60}
              autoFocus
              value={name}
              onChange={(e) => onDraft({ ...draft, name: e.target.value })}
              disabled={busy}
            />
            <fieldset disabled={busy} className="min-w-0">
              <legend className="mb-1.5 text-[0.8125rem] font-medium">I think in…</legend>
              <div className="grid grid-cols-2 gap-2">
                {MAIN.map((l) => (
                  <label key={l.code} className="language-choice">
                    <input
                      type="radio"
                      name="language"
                      value={idOf(l.code)}
                      checked={language === idOf(l.code)}
                      onChange={() => onDraft({ ...draft, language: idOf(l.code) })}
                      aria-label={l.name}
                      className="sr-only"
                    />
                    <span lang={tagOf(l.code)}>{l.label}</span>
                  </label>
                ))}
                <MoreLanguages paper disabled={busy} value={languageOf(language)?.code ?? null} onChoose={(code) => onDraft({ ...draft, language: idOf(code) })} className="language-choice" />
              </div>
            </fieldset>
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
            <KeepCard />
            <ErrorText message={notice ?? globalError} />
            {/* Clerk's bot protection mounts its challenge here when it needs one. */}
            <div id="clerk-captcha" />
            <Button type="submit" busy={busy} busyLabel="Making your card…">
              Create my card
            </Button>
          </form>
          <p className="mt-5 text-center text-[0.84rem]">
            <TextLink onClick={() => go("form", "left")} disabled={busy}>
              Use a different email
            </TextLink>
          </p>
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
          <StepHeading title="Your card is ready" sub="It opens the library. Your books are waiting inside." />
          <StatusCard dot>Signed in.</StatusCard>
        </Step>
      )}
    </div>
  );
}
