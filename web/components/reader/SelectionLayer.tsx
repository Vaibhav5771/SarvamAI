"use client";

import { useCallback, useRef, useState } from "react";

interface SelectionLayerProps {
  text: string;
  onSelect?: (selectedText: string) => void;
}

/**
 * Long-press/drag selects a passage (native browser text selection — works
 * the same for mouse drag and mobile long-press). The native highlight
 * disappears once the selection is cleared, so the chosen range is mirrored
 * into a <mark> that stays until the next selection replaces it.
 */
export function SelectionLayer({ text, onSelect }: SelectionLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<[number, number] | null>(null);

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

    setRange([start, start + selectedText.length]);
    onSelect?.(selectedText);
    selection.removeAllRanges();
  }, [onSelect]);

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
