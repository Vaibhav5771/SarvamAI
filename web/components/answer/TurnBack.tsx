import { GroundingChip, indicProps, type Grounding } from "@/components/editorial/Editorial";
import type { Verdict } from "@/features/assistant/engine";
import { cn } from "@/lib/utils";

/* The turn-back: Smriti asks you to apply the idea. The verdict is never an
   error — "not yet" is the mechanic working, so it wears the withheld slate,
   never red (spec 0001). The next thing said, or typed, is the reply. */
const LEVEL: Record<Verdict["level"], { label: string; tone: Grounding }> = {
  understood: { label: "You got it", tone: "from_book" },
  partial: { label: "Partly there", tone: "partial" },
  not_yet: { label: "Not yet", tone: "not_found" },
};

/** What the reader said, on their side of the conversation. */
export function Said({ children }: { children: string }) {
  const { lang, className } = indicProps(children);
  return (
    <p lang={lang} className={cn("ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-foreground/10 px-4 py-2.5 text-[0.9375rem] leading-normal text-foreground", className)}>
      <span className="sr-only">You said: </span>
      {children}
    </p>
  );
}

export function TurnBack({ question, verdict }: { question: string; verdict: Verdict | null }) {
  const q = indicProps(question);
  const said = verdict && indicProps(verdict.verdict_text);
  return (
    <section aria-label="Smriti asks you" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5 rounded-2xl border border-input px-4 py-3.5">
        <p className="text-xs font-medium text-muted-foreground">Smriti asks you</p>
        <p lang={q.lang} className={cn("text-[1.0625rem] leading-normal font-medium text-pretty text-foreground", q.className)}>
          {question}
        </p>
      </div>
      {verdict && said && (
        <>
          <Said>{verdict.reply}</Said>
          <div className="flex flex-col gap-3">
            <GroundingChip grounding={LEVEL[verdict.level].tone} label={LEVEL[verdict.level].label} />
            <p lang={said.lang} className={cn("text-[1.0625rem] leading-relaxed text-pretty text-foreground", said.className)}>
              {verdict.verdict_text}
            </p>
          </div>
        </>
      )}
    </section>
  );
}
