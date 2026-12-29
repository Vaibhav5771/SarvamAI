"use client";

import { Check, ChevronDown } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import { type LanguageCode, MORE, tagOf } from "@/lib/languages";
import { cn } from "@/lib/utils";

type Props = {
  /** the chosen language, also when it isn't one of these; null before there is one */
  value: LanguageCode | null;
  onChoose: (code: LanguageCode) => void;
  /** the button's looks; it has `data-chosen` when the chosen language is one of these */
  className?: string;
  languages?: readonly { code: LanguageCode; label: string; name: string }[];
  /** the colours of the sign-up form, instead of the hall's */
  paper?: boolean;
  disabled?: boolean;
};

/** The languages that have no button of their own. Once one of them is chosen, the button bears its name. */
export function MoreLanguages({ value, onChoose, className, languages = MORE, paper, disabled }: Props) {
  const chosen = languages.find((l) => l.code === value);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        disabled={disabled}
        data-chosen={!!chosen}
        aria-label={chosen ? `More languages, ${chosen.name} is chosen` : "More languages"}
        className={cn("inline-flex cursor-pointer items-center justify-center gap-1 whitespace-nowrap", className)}
      >
        <span lang={chosen && tagOf(chosen.code)} className={cn(chosen && chosen.code !== "en-IN" && "font-indic")}>
          {chosen?.label ?? "More"}
        </span>
        <ChevronDown aria-hidden className="size-3.5 shrink-0 opacity-70" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={8}
          className={cn(
            // Portalled to <body>, so it brings its own colours along.
            paper ? "card-menu" : "dark rounded-2xl bg-popover/92 backdrop-blur-md",
            "z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-52 overflow-y-auto border border-border p-1.5 text-popover-foreground shadow-xl outline-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 motion-reduce:animate-none",
          )}
        >
          <DropdownMenu.RadioGroup value={value ?? ""} onValueChange={(code) => code !== value && onChoose(code as LanguageCode)}>
            {languages.map(({ code, label, name }) => (
              <DropdownMenu.RadioItem
                key={code}
                value={code}
                textValue={name}
                className={cn("flex h-10 cursor-pointer items-center gap-3 px-3 text-[0.9375rem] outline-none data-highlighted:bg-foreground/10", !paper && "rounded-xl")}
              >
                <span lang={tagOf(code)} className={cn("flex-1", code !== "en-IN" && "font-indic")}>
                  {label}
                </span>
                {label !== name && <span className="text-xs text-muted-foreground">{name}</span>}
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
