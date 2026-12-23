"use client";

import { useCallback, useRef, useState } from "react";

interface SelectionLayerProps {
  text: string;
  onSelect?: (selectedText: string) => void;
  /** Externally-driven highlights (the sentences an answer rests on), as exact
   * offsets into `text`. The active one is the full-chroma citation; the rest are
   * quieter. All are replaced when the reader makes their own selection. */
  highlights?: Highlight[];
}

export interface Highlight {
  start: number;
  end: number;
  active: boolean;
}

/**
 * Long-press/drag selects a passage (native browser text selection — works
 * the same for mouse drag and mobile long-press). The native highlight
 * disappears once the selection is cleared, so the chosen range is mirrored
 * into a <mark> that stays until the next selection replaces it.
 *
 * Two marks, and they must never be confused: the reader's own selection is
 * a quiet ink wash, while the sentence an answer came from is the amber
 * citation with a rule in the margin — the only full-chroma amber in the
 * product (spec 0001). The rule is what keeps the citation findable when the
 * sentence wraps or sits partly below the fold.
 */
export function SelectionLayer({ text, onSelect, highlights }: SelectionLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [userRange, setUserRange] = useState<[number, number] | null>(null);
  const signature = highlights?.map((h) => `${h.start}-${h.end}`).join(",") ?? "";
  const [seenSignature, setSeenSignature] = useState(signature);

  // Fresh citations take over from whatever the user had selected before.
  // Adjusted during render rather than in an effect, so the page never paints
  // the old selection and the new citations together.
  if (signature !== seenSignature) {
    setSeenSignature(signature);
    setUserRange(null);
  }

  const handleSelection = useCallback(() => {
    const selection = window.getSelection();
    const container = containerRef.current;
    if (!selection || selection.isCollapsed || !container) return;
    if (!container.contains(selection.anchorNode) || !container.contains(selection.focusNode)) {
      return;
    }

    const selectedText = selection.toString().trim();
    if (!selectedText) return;

    const full = container.textContent ?? "";
    const start = full.indexOf(selectedText);
    if (start === -1) return;

    setUserRange([start, start + selectedText.length]);
    onSelect?.(selectedText);
    selection.removeAllRanges();
  }, [onSelect]);

  const CITED_ACTIVE =
    "border-l-[0.5cqw] border-citation-rule bg-citation py-[0.1em] pr-[0.2em] pl-[0.4em] text-paper-foreground [box-decoration-break:clone]";
  const CITED_QUIET =
    "border-l-[0.3cqw] border-citation-rule/50 bg-citation/40 py-[0.1em] pr-[0.2em] pl-[0.4em] text-paper-foreground [box-decoration-break:clone]";
  const SELECTED = "bg-paper-foreground/10 py-[0.1em] text-paper-foreground [box-decoration-break:clone]";

  // One list of marks, in page order: the reader's own selection, or the citations.
  const marks: { start: number; end: number; className: string }[] = userRange
    ? [{ start: userRange[0], end: userRange[1], className: SELECTED }]
    : [...(highlights ?? [])]
        .filter((h) => h.start >= 0 && h.end <= text.length && h.start < h.end)
        .sort((a, b) => a.start - b.start)
        .map((h) => ({ start: h.start, end: h.end, className: h.active ? CITED_ACTIVE : CITED_QUIET }));

  const parts: React.ReactNode[] = [];
  let at = 0;
  marks.forEach((m, i) => {
    if (m.start < at) return; // the server merges overlaps; never paint twice if one slips through
    parts.push(text.slice(at, m.start));
    parts.push(
      <mark key={i} className={m.className}>
        {text.slice(m.start, m.end)}
      </mark>,
    );
    at = m.end;
  });
  parts.push(text.slice(at));

  return (
    <div
      ref={containerRef}
      onMouseUp={handleSelection}
      onTouchEnd={handleSelection}
      className="h-full w-full font-serif text-[3.5cqw] leading-book whitespace-pre-wrap text-paper-foreground select-text"
    >
      {parts}
    </div>
  );
}
