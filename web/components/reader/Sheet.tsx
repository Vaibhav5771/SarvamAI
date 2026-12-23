"use client";

import { Dialog, VisuallyHidden } from "radix-ui";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A rail that slides over the book on narrow screens. */
export function Sheet({
  side,
  title,
  open,
  onOpenChange,
  children,
}: {
  side: "left" | "right" | "bottom";
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dark fixed inset-0 z-40 bg-background/70 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
        <Dialog.Content
          className={cn(
            "dark fixed z-50 flex flex-col border-border bg-background text-foreground outline-none",
            "data-[state=open]:animate-in motion-reduce:animate-none",
            side === "left" && "inset-y-0 left-0 w-[min(22rem,88vw)] border-r data-[state=open]:slide-in-from-left",
            side === "right" && "inset-y-0 right-0 w-[min(24rem,92vw)] border-l data-[state=open]:slide-in-from-right",
            side === "bottom" && "inset-x-0 bottom-0 max-h-[86dvh] rounded-t-xl border-t data-[state=open]:slide-in-from-bottom",
          )}
        >
          <VisuallyHidden.Root>
            <Dialog.Title>{title}</Dialog.Title>
          </VisuallyHidden.Root>
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <span className="font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase">
              {title}
            </span>
            <Dialog.Close className="cursor-pointer rounded-sm px-2 py-1 text-[0.8125rem] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              Close
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
