import { X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** The registration desk: a three by three grid over the library. Only the middle
    is solid; the rest is glass, and one side holds the hanging card. */
export function CardPanel({ children, card, side, foot }: { children: ReactNode; card: ReactNode; side: "left" | "right"; foot?: ReactNode }) {
  return (
    // The walk fades this element out, so it carries no motion of its own.
    <div data-entrance-card className="card-panel dark text-foreground">
      <div className="card-grid" data-side={side}>
        <div className="card-column">{card}</div>
        <main className="card-ledger">{children}</main>
        <div className="card-foot">{foot}</div>
        <Link href="/" aria-label="Close and look at the library" className="card-close">
          <X aria-hidden className="size-5" />
        </Link>
      </div>
    </div>
  );
}
