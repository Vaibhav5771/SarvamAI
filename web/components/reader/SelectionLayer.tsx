"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SelectionLayerProps {
  text: string;
  onSelect?: (selectedText: string) => void;
  /** An externally-driven highlight (the cited sentence from an answer).
   * Shown until the user makes their own selection in this page. */
  highlightText?: string;
}

/**
 * Long-press/drag selects a passage (native browser text selection — works
 * the same for mouse drag and mobile long-press). The native highlight
 * disappears once the selection is cleared, so the chosen range is mirrored
 * into a <mark> that stays until the next selection replaces it.
 */
export function SelectionLayer({ text, onSelect, highlightText }: SelectionLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [userRange, setUserRange] = useState<[number, number] | null>(null);

  useEffect(() => {
    // A fresh citation takes over from whatever the user had selected before.
    setUserRange(null);
  }, [highlightText]);

  const handleSelection = useCallback(() => {
    const selection = window.getSelection();
    const container = containerRef.current;
    if (!selection || selection.isCollapsed || !container) return;
    if (
      !container.contains(selection.anchorNode) ||
      !container.contains(selection.focusNode)
    ) {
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

  let range = userRange;
  if (!range && highlightText) {
    const start = text.indexOf(highlightText);
    if (start !== -1) range = [start, start + highlightText.length];
  }

  return (
    <div
      ref={containerRef}
      onMouseUp={handleSelection}
      onTouchEnd={handleSelection}
      className="h-full w-full select-text whitespace-pre-wrap text-[3.6cqw] leading-relaxed"
    >
      {range ? (
        <>
          {text.slice(0, range[0])}
          <mark className="rounded-xs bg-primary/25 text-inherit">
            {text.slice(range[0], range[1])}
          </mark>
          {text.slice(range[1])}
        </>
      ) : (
        text
      )}
    </div>
  );
}
