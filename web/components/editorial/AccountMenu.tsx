"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { LogOut, UserRound } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";

import { Spinner } from "@/components/auth/fields";
import { cn } from "@/lib/utils";

import { accountMenuAppearance } from "./clerkAppearance";

/* The account menu, built like the sign-in card instead of Clerk's popover:
   serif name, bordered quiet button, warm primary button, muted caption.
   The content carries `dark` itself, so it reads the warm shell tokens
   wherever the header sits, even though Radix portals it to <body>. */

const ITEM =
  "inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg text-[0.9rem] font-medium outline-none " +
  "transition-colors duration-[var(--duration-fast)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-70 " +
  "data-[highlighted]:ring-2 data-[highlighted]:ring-ring data-[highlighted]:ring-offset-2 data-[highlighted]:ring-offset-card";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

function Avatar({ src, name, size }: { src: string | null; name: string; size: "sm" | "md" }) {
  if (src)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- Clerk-hosted avatar, tiny, no optimisation needed
      <img src={src} alt="" className={cn("rounded-full object-cover ring-1 ring-border", size === "sm" ? "size-8" : "size-11")} />
    );
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex items-center justify-center rounded-full bg-muted font-serif text-foreground ring-1 ring-border",
        size === "sm" ? "size-8 text-[0.8rem]" : "size-11 text-base",
      )}
    >
      {initials(name)}
    </span>
  );
}

export function AccountMenu() {
  const { user, isLoaded } = useUser();
  const clerk = useClerk();
  const [signingOut, setSigningOut] = useState(false);

  if (!isLoaded || !user) return null;

  const name = user.fullName || user.username || "Reader";
  const avatar = user.hasImage ? user.imageUrl : null;

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={`Account menu for ${name}`}
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <Avatar src={avatar} name={name} size="sm" />
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={10}
          collisionPadding={12}
          className={cn(
            "dark z-50 w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-border bg-card p-5 text-foreground book-shadow",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1",
            "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 motion-reduce:animate-none",
          )}
        >
          <div className="flex items-center gap-3.5">
            <Avatar src={avatar} name={name} size="md" />
            <div className="min-w-0">
              <p className="font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase">Signed in as</p>
              <p className="truncate font-serif text-[1.375rem] leading-tight tracking-[-0.015em]">{name}</p>
            </div>
          </div>

          <DropdownMenu.Separator className="my-4 h-px bg-border" />

          <div className="flex flex-col gap-2.5">
            <DropdownMenu.Item
              className={cn(ITEM, "border border-input bg-card text-foreground data-[highlighted]:bg-muted hover:bg-muted")}
              onSelect={() => clerk.openUserProfile({ appearance: accountMenuAppearance })}
            >
              <UserRound aria-hidden className="size-4 text-muted-foreground" />
              Manage account
            </DropdownMenu.Item>
            <DropdownMenu.Item
              disabled={signingOut}
              className={cn(ITEM, "bg-primary text-primary-foreground hover:bg-foreground data-[highlighted]:bg-foreground")}
              onSelect={(e) => {
                e.preventDefault(); // keep the menu open while the spinner shows
                setSigningOut(true);
                void clerk.signOut({ redirectUrl: "/sign-in" });
              }}
            >
              {signingOut ? <Spinner /> : <LogOut aria-hidden className="size-4" />}
              {signingOut ? "Signing out…" : "Sign out"}
            </DropdownMenu.Item>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
