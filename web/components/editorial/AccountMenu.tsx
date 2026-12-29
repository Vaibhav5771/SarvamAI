"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { IdCard, LogOut, UserRound } from "lucide-react";
import { Popover } from "radix-ui";
import { useEffect, useState } from "react";

import { LibraryCard } from "@/components/auth/card/LibraryCard";
import { cardOf } from "@/components/auth/card/savedCards";
import { Spinner } from "@/components/auth/fields";
import { faceOf } from "@/components/auth/guest";
import { cn } from "@/lib/utils";

import { accountMenuAppearance } from "./clerkAppearance";
import { PILL } from "./pill";

/* The reader's own library card, the one they came in with, behind an icon.
   The content carries `dark` itself, so it reads the warm shell tokens
   wherever the header sits, even though Radix portals it to <body>. */

/** A portrait drawn for this number, or null until it is there. No number, no portrait. */
function useDrawnPhoto(number: string | undefined) {
  const [drawn, setDrawn] = useState<{ number: string; src: string } | null>(null);
  useEffect(() => {
    if (!number) return;
    let gone = false;
    import("@/components/auth/card/drawnPhoto").then(
      ({ drawnPhoto }) => !gone && setDrawn({ number, src: drawnPhoto(number) }),
      () => {}, // the card shows initials instead
    );
    return () => {
      gone = true;
    };
  }, [number]);
  return drawn && drawn.number === number ? drawn.src : null;
}

export function AccountMenu() {
  const { user } = useUser();
  const clerk = useClerk();
  const [signingOut, setSigningOut] = useState(false);

  const card = user ? faceOf(cardOf(user)) : null;
  // Clerk's photo is the Google account's, or one the reader uploaded.
  const drawn = useDrawnPhoto(card && !card.photo ? card.number : undefined);
  if (!card) return null;

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={`Library card of ${card.name}`}
        title="Your library card"
        className={cn(
          "dark inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-background/65 text-foreground outline-none backdrop-blur-sm",
          "transition-colors duration-[var(--duration-fast)] hover:bg-background/85 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-background/85",
        )}
      >
        <IdCard aria-hidden className="size-5" />
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="end"
          alignOffset={-8} // the padding, which leaves room for the card's shadow
          sideOffset={8}
          collisionPadding={4}
          aria-label="Your library card"
          className={cn(
            "dark z-50 max-h-(--radix-popover-content-available-height) w-[min(19rem,calc(100vw-1rem))] overflow-y-auto px-2 pb-2 text-foreground outline-none [scrollbar-width:none]",
            "[&_.library-card]:shadow-[0_2px_7px_oklch(0_0_0/35%),inset_0_1px_0_oklch(1_0_0/22%)]",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-4",
            "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 motion-reduce:animate-none",
          )}
        >
          <LibraryCard face={{ ...card, photo: card.photo ?? drawn }} complete />

          <div className="mt-3 flex justify-center gap-2">
            <Popover.Close
              className={cn(PILL, "gap-2")}
              onClick={() => clerk.openUserProfile({ appearance: accountMenuAppearance })}
            >
              <UserRound aria-hidden className="size-4" />
              Manage account
            </Popover.Close>
            <button
              type="button"
              disabled={signingOut}
              aria-busy={signingOut}
              className={cn(PILL, "gap-2 disabled:cursor-progress")}
              onClick={() => {
                setSigningOut(true);
                clerk.signOut({ redirectUrl: "/sign-in" }).catch(() => setSigningOut(false));
              }}
            >
              {signingOut ? <Spinner /> : <LogOut aria-hidden className="size-4" />}
              Sign out
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
