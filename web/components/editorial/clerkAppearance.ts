/* Clerk's account menu dressed like the auth pages. The colours point at the
   spec 0001 tokens, so they resolve to the warm dark shell as long as the
   menu renders inside a `.dark` element (see SiteHeader's portal). */

export const accountMenuAppearance = {
  variables: {
    colorBackground: "var(--card)",
    colorForeground: "var(--foreground)",
    colorMutedForeground: "var(--muted-foreground)",
    colorMuted: "var(--muted)",
    colorNeutral: "var(--foreground)",
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorBorder: "var(--border)",
    colorShadow: "var(--background)",
    fontFamily: "var(--font-geist-sans)",
    borderRadius: "0.625rem",
  },
  elements: {
    // Clerk mounts the Manage-account modal at <body>; `dark` on its backdrop
    // makes the token variables inside resolve to the warm dark shell.
    modalBackdrop: "dark",
    cardBox: "border border-border shadow-2xl",
    navbar: "bg-background border-r border-border",
    headerTitle: "font-serif font-normal tracking-[-0.015em]",
    profileSectionTitleText: "font-serif font-normal",
    avatarBox: "size-8 ring-1 ring-border",
    userButtonTrigger:
      "rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    userButtonPopoverCard: "border border-border bg-card text-foreground shadow-2xl",
    userButtonPopoverMain: "bg-card",
    userPreviewMainIdentifier: "font-serif text-[1.0625rem] font-medium tracking-[-0.01em] text-foreground",
    userPreviewSecondaryIdentifier: "text-[0.8125rem] text-muted-foreground",
    userButtonPopoverActions: "border-t border-border",
    userButtonPopoverActionButton:
      "text-[0.875rem] font-normal text-foreground transition-colors duration-[var(--duration-fast)] hover:bg-muted focus-visible:bg-muted",
    userButtonPopoverActionButtonIcon: "text-muted-foreground",
    userButtonPopoverFooter: "border-t border-border bg-background text-muted-foreground",
  },
} as const;
