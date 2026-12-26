import { IdCard, KeyRound } from "lucide-react";
import Link from "next/link";

import { Wordmark } from "@/components/editorial/Editorial";

import { hasGuestCard } from "./guest";

/** Standing outside: the whole library, and two ways to the door. */
export function Arrival() {
  return (
    <div className="arrival dark text-foreground">
      <header className="arrival-name">
        <h1>
          <Wordmark />
        </h1>
        <p>
          Ask the book. <em>In your language.</em>
        </p>
      </header>
      <main className="arrival-ways">
        <nav aria-label="Enter the library" className="flex gap-3 xs:gap-4">
          <Link href="/sign-up" className="way">
            <span className="way-icon">
              <IdCard aria-hidden strokeWidth={1.4} />
            </span>
            <span className="way-name">Register</span>
            <span className="way-note">Get a library card</span>
          </Link>
          <Link href="/sign-in" className="way">
            <span className="way-icon">
              <KeyRound aria-hidden strokeWidth={1.4} />
            </span>
            <span className="way-name">Log in</span>
            <span className="way-note">Take your card</span>
          </Link>
        </nav>
        {hasGuestCard && <p className="arrival-guest">Judging the hackathon? A guest card is waiting under Log in.</p>}
      </main>
    </div>
  );
}
