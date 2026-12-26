"use client";

import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { useRouter } from "next/navigation";

import { entrance } from "@/features/library3d/AnimationController/entrance";

import { presentCard } from "./card/present";
import { cardOf, keepCard, type CardHolder } from "./card/savedCards";
import { DEMO_EMAIL } from "./guest";

export const AFTER_AUTH_PATH = "/shelf";
/** Where the walk through the door ends. */
const HALL_PATH = "/library";

type AfterAuth = {
  session: { user: CardHolder | null; getToken: (o: { skipCache: boolean }) => Promise<string | null> };
  decorateUrl: (url: string) => string;
};

/** Clerk's own answer, not our memory of it: false once the session has ended. */
async function isLive(session: AfterAuth["session"]) {
  try {
    return (await session.getToken({ skipCache: true })) !== null;
  } catch (e) {
    // Being offline is not being signed out.
    return !(isClerkAPIResponseError(e) && e.status >= 400 && e.status < 500 && e.status !== 429);
  }
}

/** The `navigate` callback for `finalize()`. Clerk calls it only once the
 *  session is active, so a failed sign-in never starts the walk. The reader's card
 *  is kept, shown at the door, and then the walk begins. `decorateUrl`
 *  keeps Safari ITP happy and may hand back an absolute URL, which the router
 *  can't take. Both replace, so Back never lands on a finished login page. */
export function useAfterAuth() {
  const router = useRouter();
  return async ({ session, decorateUrl }: AfterAuth) => {
    router.prefetch(AFTER_AUTH_PATH);
    router.prefetch(HALL_PATH);
    if (session.user) {
      const card = cardOf(session.user);
      // The guest card always hangs on the rack; it isn't anyone's own.
      if (card.email !== DEMO_EMAIL) keepCard(card);
      await presentCard(card);
    }
    const outcome = await entrance.play(() => isLive(session));
    if (outcome === "signed-out") {
      // A full load, so nothing of the ended session is left in memory.
      window.location.replace("/sign-in");
      return;
    }
    const url = decorateUrl(outcome === "arrived" ? HALL_PATH : AFTER_AUTH_PATH);
    if (url.startsWith("http")) window.location.replace(url);
    else router.replace(url);
  };
}
