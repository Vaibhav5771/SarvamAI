import { ArrowUpRight } from "lucide-react";

import { GroundingChip, indicProps } from "@/components/editorial/Editorial";
import { cn } from "@/lib/utils";

/** A quote the answer rests on. Offsets are exact into the page's raw text;
 *  all three are null when the quote could not be found on any page. */
export interface Citation {
  page_no: number | null;
  source_page?: string;
  text: string;
  start: number | null;
  end: number | null;
}

export type Grounding = "from_book" | "partial" | "not_found";

/* The answer as Smriti gives it: how well the book backs it, her words, then
   one card per quote. Her words are set in the interface's face and the book's
   own in its serif, so who is speaking is plain. A card is the only mark of a
   source, and where there is a book to turn (`onSelectCitation`) tapping it
   opens that page. The quote lit in the book is lit
   here too, in the same amber (spec 0001). One that could not be found on a
   page is shown as text and never lights anything. */

const CARD = "flex w-full flex-col gap-1.5 rounded-2xl bg-foreground/5 px-4 py-3 text-left";

function Quote({ text, lit = false }: { text: string; lit?: boolean }) {
  const { lang, className } = indicProps(text);
  return (
    <span lang={lang} className={cn("line-clamp-4 font-serif text-[0.875rem] leading-relaxed", lit ? "text-foreground" : "text-muted-foreground", className)}>
      <span className={cn("box-decoration-clone rounded-[3px] transition-colors duration-[var(--duration-base)]", lit && "bg-citation")}>{text}</span>
    </span>
  );
}

export function AnswerCard({
  answer,
  grounding,
  citations,
  reading = false,
  activeCitation,
  onSelectCitation,
}: {
  answer: string;
  grounding: Grounding;
  citations: Citation[];
  reading?: boolean;
  activeCitation?: number;
  onSelectCitation?: (index: number) => void;
}) {
  const { lang, className } = indicProps(answer);
  return (
    <article className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <GroundingChip grounding={grounding} />
        {reading && (
          <span
            title="Smriti is interpreting here, beyond what the page literally says."
            className="rounded-full bg-foreground/8 px-2.5 py-1 text-xs font-medium text-muted-foreground"
          >
            A reading
          </span>
        )}
      </div>
      <p lang={lang} className={cn("text-[1.0625rem] leading-relaxed text-pretty text-foreground", className)}>
        {answer}
      </p>
      {citations.length > 0 && (
        <ul aria-label="Quotes from the book" className="flex flex-col gap-2">
          {citations.map((c, index) => {
            const lit = index === activeCitation;
            const located = c.page_no !== null && c.start !== null;
            const page = `Page ${c.source_page || c.page_no}`;
            return (
              <li key={`${index}-${c.start}`}>
                {located && onSelectCitation ? (
                  <button
                    type="button"
                    aria-pressed={lit}
                    onClick={() => onSelectCitation(index)}
                    className={cn(
                      CARD,
                      "group cursor-pointer outline-none transition-colors duration-[var(--duration-fast)] hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring",
                    )}
                  >
                    <span className="flex items-center justify-between text-xs font-medium text-muted-foreground tabular-nums group-hover:text-foreground">
                      {page}
                      <ArrowUpRight aria-hidden className="size-4" />
                    </span>
                    <Quote text={c.text} lit={lit} />
                  </button>
                ) : (
                  <div className={CARD}>
                    {located && <span className="text-xs font-medium text-muted-foreground tabular-nums">{page}</span>}
                    <Quote text={c.text} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
