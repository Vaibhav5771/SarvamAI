"use client";

import { Check, ChevronUp } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import { PILL } from "@/components/editorial/pill";
import { cn } from "@/lib/utils";

import { GENRES } from "../data/cabinets";

type Props = {
  /** where the reader is or is walking to, also when that is no genre */
  at: string | null;
  onChoose: (id: string) => void;
  /** lights up the cabinet in the hall */
  onHover: (id: string | null) => void;
};

/** The eight genres behind one button, opening upwards. At one of them, the button bears its name. */
export function GenreMenu({ at, onChoose, onHover }: Props) {
  const here = GENRES.find((g) => g.id === at);
  return (
    <DropdownMenu.Root modal={false} onOpenChange={(open) => !open && onHover(null)}>
      <DropdownMenu.Trigger
        aria-current={here ? "location" : undefined}
        aria-label={here ? `Genres, you are at ${here.label}` : undefined}
        className={cn(PILL, "group gap-1.5 aria-[current]:bg-primary aria-[current]:text-primary-foreground data-[state=open]:not-aria-[current]:bg-background/85")}
      >
        {here?.label ?? "Genres"}
        <ChevronUp aria-hidden className="size-4 opacity-70 transition-transform duration-[var(--duration-fast)] group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="top"
          sideOffset={10}
          collisionPadding={8}
          className={cn(
            // Portalled to <body>, so it brings its own colours along.
            "dark z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-48 overflow-y-auto rounded-2xl border border-border bg-popover/92 p-1.5 text-popover-foreground shadow-xl outline-none backdrop-blur-md",
            // While it fades out, passing over it must not light up a cabinet again.
            "data-[state=closed]:pointer-events-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 motion-reduce:animate-none",
          )}
        >
          <DropdownMenu.RadioGroup value={here?.id ?? ""}>
            {GENRES.map(({ id, label }) => (
              // onSelect, not onValueChange: choosing the genre they stand at counts too, it shuts the door.
              <DropdownMenu.RadioItem
                key={id}
                value={id}
                onSelect={() => onChoose(id)}
                onFocus={() => onHover(id)}
                onBlur={() => onHover(null)}
                className="flex h-10 cursor-pointer items-center gap-3 rounded-xl px-3 text-[0.9375rem] outline-none data-highlighted:bg-foreground/10"
              >
                <span className="flex-1">{label}</span>
                <span aria-hidden className="size-4">
                  <DropdownMenu.ItemIndicator>
                    <Check className="size-4" />
                  </DropdownMenu.ItemIndicator>
                </span>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
