import { useSyncExternalStore } from "react";

import { idOf, languageOf } from "@/lib/languages";

import { cardNumber, type CardFace } from "./cardFace";

/* The cards kept on this computer. A card is a reminder of who reads here, never
   a key: no password and no session is stored, and taking one still asks for proof. */

export type SavedCard = CardFace & {
  id: string;
  name: string;
  email: string;
  method: "password" | "google";
  lastUsed: number;
};

const KEY = "smriti.cards";
const KEEP = "smriti.keep-card"; // survives the trip to Google and back
const MAX = 5;
const NONE: SavedCard[] = [];

let raw: string | null = null;
let cards = NONE;
const listeners = new Set<() => void>();

const isCard = (c: unknown): c is SavedCard => {
  const k = c as Partial<SavedCard> | null;
  return !!k && typeof k.id === "string" && typeof k.name === "string" && typeof k.email === "string" && (k.method === "password" || k.method === "google");
};

/** Storage can be blocked, full, or edited by hand. None of that may stop a login. */
function read(): SavedCard[] {
  try {
    const now = localStorage.getItem(KEY);
    if (now === raw) return cards;
    raw = now;
    const list: unknown = now ? JSON.parse(now) : [];
    cards = Array.isArray(list) ? list.filter(isCard).slice(0, MAX) : NONE;
  } catch {
    cards = NONE;
  }
  return cards;
}

function write(next: SavedCard[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next.slice(0, MAX)));
  } catch {
    // Not remembered, that's all.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    removeEventListener("storage", listener);
  };
}

/** Newest first. Empty on the server, and until the browser has read its storage. */
export const useSavedCards = () => useSyncExternalStore(subscribe, read, () => NONE);

export const forgetCard = (id: string) => write(read().filter((c) => c.id !== id));

export function setKeepCard(keep: boolean) {
  try {
    if (keep) sessionStorage.removeItem(KEEP);
    else sessionStorage.setItem(KEEP, "no");
  } catch {}
}

function wantsCardKept() {
  try {
    return sessionStorage.getItem(KEEP) !== "no";
  } catch {
    return false;
  }
}

/** The parts of Clerk's user this reads. */
export type CardHolder = {
  id: string;
  fullName: string | null;
  username: string | null;
  primaryEmailAddress: { emailAddress: string } | null;
  hasImage: boolean;
  imageUrl: string;
  passwordEnabled: boolean;
  unsafeMetadata: Record<string, unknown>;
  createdAt: Date | null;
};

export function cardOf(user: CardHolder): SavedCard {
  const language = languageOf(user.unsafeMetadata.language);
  const email = user.primaryEmailAddress?.emailAddress ?? "";
  const given = user.unsafeMetadata.displayName;
  return {
    id: user.id,
    name: user.fullName || (typeof given === "string" && given) || user.username || email.split("@")[0] || "Reader",
    email,
    photo: user.hasImage ? user.imageUrl : null,
    language: language && idOf(language.code),
    number: cardNumber(user.id),
    issued: user.createdAt?.toISOString(),
    method: user.passwordEnabled ? "password" : "google",
    lastUsed: Date.now(),
  };
}

export function keepCard(card: SavedCard) {
  if (!wantsCardKept()) return forgetCard(card.id);
  write([card, ...read().filter((c) => c.id !== card.id)]);
}
