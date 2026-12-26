"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { setKeepCard } from "./card/savedCards";

/* Shared primitives for the auth screens. Every colour is a token from
   globals.css (spec 0001); nothing here carries a raw value. */

type FieldError = { code: string; message: string; longMessage?: string } | null | undefined;

// Clerk's messages are accurate but stiff. Rewrite the common ones in the
// product's voice; fall through to Clerk's own wording for the rest.
const FRIENDLY: Record<string, string> = {
  form_password_incorrect: "That password doesn't match this email.",
  form_identifier_not_found: "We couldn't find an account with that email.",
  form_identifier_exists: "An account with this email already exists. Log in instead.",
  form_code_incorrect: "That code doesn't match. Check the most recent email.",
  verification_expired: "That code has expired. Send a new one.",
  form_password_pwned: "This password has appeared in a data breach. Choose another.",
  form_password_length_too_short: "Use 8 or more characters.",
};

export function friendly(err: FieldError): string | null {
  if (!err) return null;
  return FRIENDLY[err.code] ?? err.longMessage ?? err.message;
}

const inputBase =
  "h-11 w-full rounded-lg border border-input bg-card px-3.5 text-[0.9375rem] text-foreground " +
  "placeholder:text-muted-foreground transition-colors duration-[var(--duration-fast)] " +
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background " +
  "disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-destructive";

type TextFieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  aside?: ReactNode;
};

export function TextField({ label, hint, error, aside, className, ...props }: TextFieldProps) {
  const id = useId();
  const errId = `${id}-err`;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[0.8125rem] font-medium">
          {label}
        </label>
        {aside}
      </div>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errId : undefined}
        className={cn(inputBase, className)}
        {...props}
      />
      {hint}
      <ErrorText id={errId} message={error} />
    </div>
  );
}

type PasswordFieldProps = Omit<TextFieldProps, "type"> & { onValue?: (v: string) => void };

export function PasswordField({ label, hint, error, aside, onValue, ...props }: PasswordFieldProps) {
  const id = useId();
  const errId = `${id}-err`;
  const capsId = `${id}-caps`;
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const described = [error ? errId : null, caps ? capsId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[0.8125rem] font-medium">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative flex items-center">
        <input
          id={id}
          type={shown ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          className={cn(inputBase, "pr-16")}
          onKeyDown={(e) => setCaps(e.getModifierState("CapsLock"))}
          onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
          onChange={(e) => onValue?.(e.target.value)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-pressed={shown}
          aria-label={shown ? "Hide password" : "Show password"}
          disabled={props.disabled}
          className="absolute right-1.5 h-8 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {caps && (
        <p id={capsId} className="text-[0.78rem] text-muted-foreground">
          Caps Lock is on.
        </p>
      )}
      {hint}
      <ErrorText id={errId} message={error} />
    </div>
  );
}

export function ErrorText({ id, message }: { id?: string; message?: string | null }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-[0.8125rem] leading-snug text-destructive">
      {message}
    </p>
  );
}

/** Six boxes that behave as one code field: auto-advance, backspace, paste. */
export function OtpInput({
  value,
  onChange,
  error,
  disabled,
  label = "Verification code",
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  disabled?: boolean;
  label?: string;
}) {
  const id = useId();
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  const setAt = (i: number, ch: string) => {
    const next = digits.slice();
    next[i] = ch;
    onChange(next.join("").slice(0, 6));
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-0`} className="text-[0.8125rem] font-medium">
        {label}
      </label>
      <div role="group" aria-label={label} className="grid grid-cols-6 gap-2">
        {digits.map((d, i) => (
          <input
            key={i}
            id={`${id}-${i}`}
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={d}
            disabled={disabled}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={1}
            aria-label={`Digit ${i + 1}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-err` : undefined}
            className={cn(inputBase, "h-12 px-0 text-center font-serif text-xl font-medium")}
            onChange={(e) => {
              const ch = e.target.value.replace(/\D/g, "").slice(-1);
              setAt(i, ch);
              if (ch && i < 5) refs.current[i + 1]?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !d && i > 0) refs.current[i - 1]?.focus();
            }}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
              if (!text) return;
              e.preventDefault();
              onChange(text);
              refs.current[Math.min(text.length, 6) - 1]?.focus();
            }}
          />
        ))}
      </div>
      <ErrorText id={`${id}-err`} message={error} />
    </div>
  );
}

export function Spinner() {
  return (
    <span
      aria-hidden
      className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}

const btnBase =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg text-[0.9rem] font-medium " +
  "transition-colors duration-[var(--duration-fast)] disabled:cursor-not-allowed disabled:opacity-70 " +
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const variants = {
  primary: "bg-primary text-primary-foreground hover:enabled:bg-foreground",
  oauth: "border border-input bg-card text-foreground hover:enabled:bg-muted",
  quiet: "border border-border bg-transparent text-foreground hover:enabled:border-input hover:enabled:bg-card",
};

// `hover:enabled:` never matches an <a>, so links styled as buttons get
// their own hover strings.
const linkVariants = {
  primary: "bg-primary text-primary-foreground hover:bg-foreground",
  quiet: "border border-border bg-transparent text-foreground hover:border-input hover:bg-card",
};

/** Button styling for a next/link. */
export function buttonClasses(variant: keyof typeof linkVariants = "primary") {
  return cn(btnBase, linkVariants[variant]);
}

export function Button({
  variant = "primary",
  busy,
  busyLabel,
  children,
  className,
  ...props
}: ComponentProps<"button"> & {
  variant?: keyof typeof variants;
  busy?: boolean;
  busyLabel?: string;
}) {
  return (
    <button
      aria-busy={busy || undefined}
      disabled={busy || props.disabled}
      className={cn(btnBase, variants[variant], className)}
      {...props}
    >
      {busy ? (
        <>
          <Spinner />
          <span>{busyLabel ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function TextLink({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "cursor-pointer rounded-sm text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        className
      )}
      {...props}
    />
  );
}

export function Divider() {
  return (
    <div className="my-4 flex items-center gap-3.5 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** Google's mark in its own colours, as its sign-in buttons are meant to carry it. */
export function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-[1.125rem]">
      <path fill="var(--google-blue)" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="var(--google-green)" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="var(--google-yellow)" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="var(--google-red)" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.06L5.84 9.9C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}

/** One screen of the flow. Remounting on `stepKey` replays the page turn. */
export function Step({
  stepKey,
  dir,
  children,
}: {
  stepKey: string;
  dir: "left" | "right";
  children: ReactNode;
}) {
  return (
    <div key={stepKey} className={dir === "right" ? "animate-page-in-right" : "animate-page-in-left"}>
      {children}
    </div>
  );
}

export function StepHeading({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <div className="mb-7 text-center">
      <h1 className="font-serif text-[clamp(1.75rem,2.5vw,2.25rem)] leading-[1.12] font-normal tracking-[-0.02em] text-balance [overflow-wrap:anywhere]">{title}</h1>
      {sub && <p className="mt-2.5 text-sm text-pretty text-muted-foreground [overflow-wrap:anywhere]">{sub}</p>}
    </div>
  );
}

export function StatusCard({ children, dot }: { children: ReactNode; dot?: boolean }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-lg border border-border bg-card p-5 text-sm">
      {dot ? <span aria-hidden className="size-2 shrink-0 rounded-full bg-grounded" /> : <Spinner />}
      <span>{children}</span>
    </div>
  );
}

/** Countdown for "Resend code". Runs from mount; `restart()` begins it again. */
export function useCountdown(seconds = 30) {
  const [left, setLeft] = useState(seconds);
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    const t = setInterval(() => {
      setLeft((l) => {
        if (l <= 1) {
          clearInterval(t);
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [epoch]);
  const restart = () => {
    setLeft(seconds);
    setEpoch((e) => e + 1);
  };
  return { left, restart };
}

/** "Resend code" with its 30s cooldown, beside a way back. */
export function ResendRow({
  onResend,
  onBack,
  backLabel,
}: {
  onResend: () => Promise<unknown>;
  onBack: () => void;
  backLabel: string;
}) {
  const { left, restart } = useCountdown(30);
  return (
    <div className="flex items-center justify-between gap-3 text-[0.8125rem] text-muted-foreground">
      <TextLink
        disabled={left > 0}
        onClick={async () => {
          await onResend();
          restart();
        }}
      >
        {left > 0 ? `Resend code (${left}s)` : "Resend code"}
      </TextLink>
      <TextLink onClick={onBack}>{backLabel}</TextLink>
    </div>
  );
}

/** Whether this computer should show the reader's card next time. */
export function KeepCard() {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-[0.8125rem] text-muted-foreground">
      <input
        type="checkbox"
        defaultChecked
        onChange={(e) => setKeepCard(e.target.checked)}
        className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      Keep my card on this computer
    </label>
  );
}
