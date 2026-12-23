import AICitations, { type AnswerPart, type CitationSource } from "@/components/kokonutui/ai-citations";
import { GroundingChip } from "@/components/editorial/Editorial";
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

/* The answer as the author gives it: the grounding chip (and a "reading" chip
   when the author is interpreting rather than quoting), then the answer, then
   one chip per quote. The wash lives on the page itself, so the rail keeps its
   own citations quiet. A quote that could not be found on a page is shown as
   text here and never lights anything. */

const CHIP =
  "cursor-pointer rounded-full border px-2.5 py-1 font-serif text-[0.6875rem] tracking-[0.14em] uppercase outline-none transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function AnswerCard({
  answer,
  grounding,
  citations,
  reading = false,
  activeCitation = 0,
  onSelectCitation,
}: {
  answer: string;
  grounding: Grounding;
  citations: Citation[];
  reading?: boolean;
  activeCitation?: number;
  onSelectCitation?: (index: number) => void;
}) {
  const located = citations.flatMap((c, index) => (c.page_no !== null && c.start !== null ? [{ c, index }] : []));
  const unlocated = citations.filter((c) => c.page_no === null || c.start === null);

  const sources: CitationSource[] = located.map(({ c, index }) => ({
    id: `q${index}`,
    title: `Page ${c.source_page || c.page_no}`,
    url: `#page-${c.page_no}`,
    site: `p. ${c.source_page || c.page_no}`,
    snippet: c.text,
  }));

  const parts: AnswerPart[] =
    sources.length > 0 ? [{ text: answer, cite: [sources[0].id] }] : [{ text: answer }];

  return (
    <article className="flex flex-col gap-3 border-t border-border pt-5">
      <div className="flex flex-wrap items-center gap-2">
        <GroundingChip grounding={grounding} />
        {reading && (
          <span
            title="The author is interpreting here, beyond what the page literally says."
            className="rounded-full border border-border px-2.5 py-1 font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase"
          >
            A reading
          </span>
        )}
      </div>
      <AICitations parts={parts} sources={sources} />

      {located.length > 0 && onSelectCitation && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Quotes on the page">
          {located.map(({ c, index }) => (
            <button
              key={`${index}-${c.start}`}
              type="button"
              aria-pressed={index === activeCitation}
              onClick={() => onSelectCitation(index)}
              className={cn(
                CHIP,
                index === activeCitation
                  ? "border-citation-rule text-foreground"
                  : "border-border text-muted-foreground hover:border-input hover:text-foreground",
              )}
            >
              Page {c.source_page || c.page_no}
            </button>
          ))}
        </div>
      )}

      {unlocated.length > 0 && (
        <ul className="flex flex-col gap-2 border-l-2 border-border pl-3">
          {unlocated.map((c) => (
            <li key={c.text} className="font-serif text-[0.875rem] leading-relaxed text-muted-foreground italic">
              {c.text}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
