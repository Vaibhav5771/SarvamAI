"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { initials, maskEmail, type CardFace } from "./card/cardFace";
import { HangingCard } from "./card/HangingCard";
import { forgetCard, useSavedCards } from "./card/savedCards";
import { CardPanel } from "./CardPanel";
import { DemoAccess } from "./DemoAccess";
import { StepHeading, buttonClasses } from "./fields";
import { GUEST_FACE, hasGuestCard } from "./guest";
import { SignInFlow, type Taking } from "./SignInFlow";

const GUEST = "guest";
const OTHER = "other";
const GUEST_HASH = "#guest";

function RackRow({ face, line, onPick, href, children }: { face: CardFace; line: string; onPick: () => void; /** where a click leads before the page's code is here */ href?: string; children?: ReactNode }) {
  const inside = (
    <>
      <span aria-hidden className="rack-photo">
        {face.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- Clerk-hosted avatar, tiny
          <img src={face.photo} alt="" className="size-full object-cover" />
        ) : (
          initials(face.name ?? "")
        )}
      </span>
      <span className="min-w-0 text-left">
        <span className="block truncate font-medium">{face.name}</span>
        <span className="block truncate text-[0.78rem] text-muted-foreground">{line}</span>
      </span>
    </>
  );
  return (
    <li className="rack-row">
      {href ? (
        <a
          href={href}
          onClick={(e) => {
            e.preventDefault();
            onPick();
          }}
          className="rack-pick"
        >
          {inside}
        </a>
      ) : (
        <button type="button" onClick={onPick} className="rack-pick">
          {inside}
        </button>
      )}
      {children}
    </li>
  );
}

/** Logging in is taking your card off the rack. Cards kept on this computer hang
    here; choosing one brings it down, and its owner's proof lets it be taken. */
export function LogIn() {
  const cards = useSavedCards();
  const [picked, setPicked] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const taking = useRef<Taking>(null);

  useLayoutEffect(() => {
    // They chose the guest card before this page could hear them, so the address says it.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server can't know the hash
    if (hasGuestCard && location.hash === GUEST_HASH) setPicked(GUEST);
    // Next keeps this page, hidden: come back to the whole rack.
    return () => {
      setPicked(null);
      setEmail("");
    };
  }, []);

  const card = cards.find((c) => c.id === picked);
  const rack = () => {
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    setPicked(null);
  };
  const guestRow = hasGuestCard && <RackRow face={GUEST_FACE} line="For judges and visitors" onPick={() => setPicked(GUEST)} href={GUEST_HASH} />;

  let view: ReactNode;
  let face: CardFace | null;
  if (picked === GUEST) {
    face = GUEST_FACE;
    view = <DemoAccess ref={taking} onBack={rack} />;
  } else if (card) {
    face = card;
    view = <SignInFlow key={card.id} ref={taking} card={card} onBack={rack} />;
  } else if (picked === OTHER || !cards.length) {
    face = { email };
    view = (
      <>
        <SignInFlow key={OTHER} ref={taking} onEmail={setEmail} onBack={cards.length ? rack : undefined} />
        {!cards.length && guestRow && <ul className="mt-6 border-t border-border pt-5">{guestRow}</ul>}
      </>
    );
  } else {
    face = null;
    view = (
      <div className="animate-page-in-left">
        <StepHeading title="Take your card" sub="These cards are kept on this computer." />
        <ul className="flex flex-col gap-2.5">
          {cards.map((c) => (
            <RackRow key={c.id} face={c} line={maskEmail(c.email)} onPick={() => setPicked(c.id)}>
              <button type="button" onClick={() => forgetCard(c.id)} aria-label={`Forget ${c.name}'s card on this computer`} title="Forget this card" className="rack-forget">
                <X aria-hidden className="size-4" />
              </button>
            </RackRow>
          ))}
          {guestRow}
        </ul>
        <button type="button" onClick={() => setPicked(OTHER)} className={`${buttonClasses("quiet")} mt-5 cursor-pointer`}>
          Use another account
        </button>
        <p className="mt-5 text-center text-[0.84rem] text-muted-foreground">
          New to Smriti?{" "}
          <Link href="/sign-up" className="text-foreground underline decoration-border underline-offset-[3px] hover:decoration-foreground">
            Get a library card
          </Link>
        </p>
      </div>
    );
  }

  return (
    <CardPanel
      side="right"
      // A new key hangs a new card, so each choice drops in.
      card={face && <HangingCard key={picked ?? OTHER} face={face} onTake={() => taking.current?.take()} />}
      foot="On a shared computer, forget your card when you leave."
    >
      {view}
    </CardPanel>
  );
}
