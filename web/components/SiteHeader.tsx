"use client";

import { Show, SignInButton, SignUpButton } from "@clerk/nextjs";
import { usePathname } from "next/navigation";

import { AccountMenu } from "@/components/editorial/AccountMenu";

// Auth pages, and the SSO hand-off between them, are full-bleed: they
// carry their own wordmark, so the app header would only compete with it.
// So does the reading hall.
const BARE_PREFIXES = ["/sign-in", "/sign-up", "/sso-callback", "/library"];

export function SiteHeader() {
  const pathname = usePathname();
  if (pathname === "/" || BARE_PREFIXES.some((p) => pathname.startsWith(p))) return null;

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
