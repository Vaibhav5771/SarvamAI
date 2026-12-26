"use client";

import { useState } from "react";

import { HangingCard } from "./card/HangingCard";
import { CardPanel } from "./CardPanel";
import { SignUpFlow, type Draft } from "./SignUpFlow";

/** Registering is being issued a library card: what is typed appears on it. */
export function Register() {
  const [draft, setDraft] = useState<Draft>({});
  return (
    <CardPanel side="left" card={<HangingCard face={draft} />} foot={<>By getting a card, you agree to Smriti&apos;s terms and privacy policy.</>}>
      <SignUpFlow draft={draft} onDraft={setDraft} />
    </CardPanel>
  );
}
