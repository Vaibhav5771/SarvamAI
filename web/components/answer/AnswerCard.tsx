import AICitations, {
  type AnswerPart,
  type CitationSource,
} from "@/components/kokonutui/ai-citations";
import { Badge } from "@/components/ui/badge";

export interface Citation {
  page_no: number;
  source_page: string;
  text: string;
}

export type Grounding = "from_book" | "partial" | "not_found";

interface AnswerCardProps {
  answer: string;
  grounding: Grounding;
  citations: Citation[];
}

const GROUNDING_LABEL: Record<Grounding, string> = {
  from_book: "From the book",
  partial: "Partially grounded",
  not_found: "Not in this book",
};

const GROUNDING_VARIANT: Record<Grounding, "default" | "secondary" | "destructive"> = {
  from_book: "default",
  partial: "secondary",
  not_found: "destructive",
};

export function AnswerCard({ answer, grounding, citations }: AnswerCardProps) {
  const sources: CitationSource[] = citations.map((citation) => ({
    id: `p${citation.page_no}`,
    title: `Page ${citation.page_no}`,
    url: `#page-${citation.page_no}`,
    site: `p. ${citation.page_no}`,
    snippet: citation.text,
  }));

  const parts: AnswerPart[] =
    sources.length > 0 ? [{ text: answer, cite: [sources[0].id] }] : [{ text: answer }];

  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      <Badge variant={GROUNDING_VARIANT[grounding]}>{GROUNDING_LABEL[grounding]}</Badge>
      <AICitations parts={parts} sources={sources} />
    </div>
  );
}
