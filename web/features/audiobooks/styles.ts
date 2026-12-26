const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring";
const QUIET = "cursor-pointer text-foreground/85 transition-colors duration-[var(--duration-fast)] hover:bg-foreground/10 hover:text-foreground disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent";

/** The buttons of the tablet. */
export const ROUND = `inline-flex size-10 shrink-0 items-center justify-center rounded-full ${QUIET} ${FOCUS}`;
export const TEXT = `inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm whitespace-nowrap ${QUIET} ${FOCUS}`;
export const MAIN = `inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-primary px-5 text-sm font-medium whitespace-nowrap text-primary-foreground transition-colors duration-[var(--duration-fast)] hover:bg-primary/88 disabled:cursor-default disabled:opacity-50 ${FOCUS} focus-visible:ring-offset-2 focus-visible:ring-offset-background`;
export const CHIP = `h-8 shrink-0 cursor-pointer rounded-full border border-white/12 bg-white/6 px-3 text-[0.8125rem] whitespace-nowrap text-muted-foreground transition-colors duration-[var(--duration-fast)] hover:text-foreground aria-pressed:border-transparent aria-pressed:bg-primary aria-pressed:text-primary-foreground ${FOCUS}`;
