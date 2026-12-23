"use client";

import { useState } from "react";

import { AnswerCard, type Citation, type Grounding } from "@/components/answer/AnswerCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApi } from "@/lib/api";

interface AskResponse {
  turn_id: number;
  grounding: Grounding;
  answer: string;
  citations: Citation[];
  turn_back: string | null;
  audio_url: string | null;
}

interface ConversationRailProps {
  bookId: string;
  atPage: number | null;
  selectedText: string | null;
  onAnswer?: (citation: Citation | null) => void;
}

export function ConversationRail({
  bookId,
  atPage,
  selectedText,
  onAnswer,
}: ConversationRailProps) {
  const { apiFetch } = useApi();
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function ask(event: React.FormEvent) {
    event.preventDefault();
    if (!question.trim() || loading) return;

    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch(`/books/${bookId}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: question,
          lang: "en-IN",
          at_page: atPage,
          selected_text: selectedText,
        }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const data = (await res.json()) as AskResponse;
      setResult(data);
      onAnswer?.(data.citations[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 border-l p-4">
      {selectedText && (
        <p className="rounded-md border bg-muted/50 p-2 text-xs text-foreground">
          Selected: &ldquo;{selectedText}&rdquo;
        </p>
      )}

      <form className="flex flex-col gap-2" onSubmit={ask}>
        <Input
          disabled={loading}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about this book…"
          value={question}
        />
        <Button disabled={loading || !question.trim()} type="submit">
          {loading ? "Asking…" : "Ask"}
        </Button>
      </form>

      {error && <p className="text-xs text-destructive">{error}</p>}

      {result && (
        <AnswerCard
          answer={result.answer}
          citations={result.citations}
          grounding={result.grounding}
        />
      )}
    </div>
  );
}
