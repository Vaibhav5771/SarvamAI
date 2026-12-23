// Present but empty in P4 — filled in by P5 (ask/answer flow).
export function ConversationRail({ selectedText }: { selectedText: string | null }) {
  return (
    <div className="flex flex-col gap-2 border-l p-4 text-sm text-muted-foreground">
      <p>Ask &amp; answer — P5</p>
      {selectedText && (
        <p className="rounded-md border bg-muted/50 p-2 text-xs text-foreground">
          Selected: &ldquo;{selectedText}&rdquo;
        </p>
      )}
    </div>
  );
}
