"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { useCallback, useSyncExternalStore } from "react";

import { DEMO_EMAIL } from "@/components/auth/guest";

import { idOf, type LanguageCode, languageOf } from "./languages";

/* The reader's language, the same one for Smriti, the reading panel and the audiobooks. It is kept in their account,
   where the sign-up form puts it too. All guests share one account, so theirs is only remembered until the page is
   loaded again or they log in again: each guest is asked. */

let picked: { session: string; code: LanguageCode } | null = null;
let saving: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useLanguage() {
  const { user } = useUser();
  const { sessionId } = useAuth();
  const now = useSyncExternalStore(subscribe, () => picked, () => null);
  const guest = !!DEMO_EMAIL && user?.primaryEmailAddress?.emailAddress === DEMO_EMAIL;
  const chosen = (now && now.session === sessionId ? now.code : guest ? null : languageOf(user?.unsafeMetadata.language)?.code) ?? null;

  const choose = useCallback(
    (code: LanguageCode) => {
      if (!sessionId) return;
      picked = { session: sessionId, code };
      listeners.forEach((l) => l());
      if (!user || guest) return;
      // One after the other, so the last choice is the one that stays. If it can't be kept, it holds for this visit
      // and they are asked again in the next.
      saving = saving.then(() => user.updateMetadata({ unsafeMetadata: { language: idOf(code) } })).catch(() => console.warn("the language could not be saved to the account"));
    },
    [user, guest, sessionId],
  );

  return { /** what to speak: English until they have chosen */ lang: chosen ?? "en-IN", chosen, /** false while the account is still on its way, when `chosen` says nothing */ known: !!user && !!sessionId, choose };
}
