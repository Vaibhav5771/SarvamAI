"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { entrance } from "./entrance";

/** Holds the login pages: shuts them off during the walk, and draws what goes over it. */
export function EntrancePanel({ children }: { children: ReactNode }) {
  const phase = useSyncExternalStore(entrance.subscribe, entrance.phase, () => "idle" as const);
  return (
    <>
      {/* Clipped, so the card can come up close without the page growing a scrollbar. */}
      <div data-entrance-panel inert={phase !== "idle"} className="flex flex-1 flex-col overflow-clip">
        {children}
      </div>
      <div data-entrance-veil aria-hidden className="dark pointer-events-none invisible fixed inset-0 z-40 bg-background opacity-0" />
      {phase === "walking" && (
        <div className="dark fixed right-6 bottom-6 z-30 text-foreground">
          <p role="status" className="sr-only">
            Signed in. Walking into the library.
          </p>
          <button
            type="button"
            autoFocus
            onClick={() => entrance.skip()}
            className="h-11 cursor-pointer rounded-full bg-background/60 px-5 text-sm outline-none hover:bg-background/80 focus-visible:ring-2 focus-visible:ring-ring"
          >
            Skip
          </button>
        </div>
      )}
    </>
  );
}
