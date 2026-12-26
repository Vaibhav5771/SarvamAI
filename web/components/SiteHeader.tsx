"use client";

import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Wordmark } from "@/components/editorial/Editorial";
import { AccountMenu } from "@/components/editorial/AccountMenu";

// Auth pages, and the SSO hand-off between them, are full-bleed: they
// carry their own wordmark, so the app header would only compete with it.
// The reader carries its own masthead (book title, page, rails).
// So does the reading hall.
const BARE_PREFIXES = ["/sign-in", "/sign-up", "/sso-callback", "/read", "/library"];

export function SiteHeader() {
  const pathname = usePathname();
  if (pathname === "/" || BARE_PREFIXES.some((p) => pathname.startsWith(p))) return null;

  // The shelf sits on the dark shell, so its masthead does too. h-16 is kept
  // because the reader rails size themselves to calc(100dvh - 4rem).
  if (pathname.startsWith("/shelf")) {
    return (
      <header className="dark flex h-16 items-center justify-between border-b border-border bg-background px-5 text-foreground xs:px-7 lg:px-[clamp(2rem,5vw,5rem)]">
        <Link
          href="/shelf"
          aria-label="Smriti, your shelf"
          className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <Wordmark size="sm" className="xs:hidden" />
          <Wordmark className="hidden xs:flex" />
        </Link>
        <Show when="signed-in">
          <div className="flex items-center gap-5">
            <Link
              href="/library"
              className="rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Reading hall
            </Link>
            <AccountMenu />
          </div>
        </Show>
      </header>
    );
  }

  return (
    <header className="flex h-16 items-center justify-end gap-4 border-b px-4">
      <Show when="signed-out">
        <SignInButton />
        <SignUpButton />
      </Show>
      <Show when="signed-in">
        <AccountMenu />
      </Show>
    </header>
  );
}
