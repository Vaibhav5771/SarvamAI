import type { CardFace } from "./card/cardFace";

/** The seeded demo account (docs/demo-account.md). The guest card exists only where both are set. */
export const DEMO_EMAIL = process.env.NEXT_PUBLIC_DEMO_EMAIL;
export const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD;

export const hasGuestCard = !!DEMO_EMAIL && !!DEMO_PASSWORD;
export const GUEST_FACE: CardFace = { name: "Guest reader", email: "For judges and visitors", number: "SM 000 000" };
