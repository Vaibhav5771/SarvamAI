"use client";

import { useState } from "react";

import { Button } from "@/components/auth/fields";
import { GroundingChip, indicProps, type Grounding } from "@/components/editorial/Editorial";
import type { IslandTask } from "@/components/kokonutui/status-island";
import { HoldToTalk } from "@/components/voice/HoldToTalk";
import { useApi } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface ReplyResponse {
  reply: string;
  level: "understood" | "partial" | "not_yet";
  verdict_text: string;
  memory_delta: { fact: string } | null;
  audio_url: string | null;
  tts_engine: "sarvam" | "device";
  language_code: string;
}

/* The turn-back: the book asks you to apply the idea. The verdict is never
   an error — "not yet" is the mechanic working, so it wears the withheld
   slate, never red (spec 0001). */
const LEVEL: Record<ReplyResponse["level"], { label: string; tone: Grounding }> = {
  understood: { label: "You got it", tone: "from_book" },
  partial: { label: "Partly there", tone: "partial" },
  not_yet: { label: "Not yet", tone: "not_found" },
};

interface TurnBackProps {
  bookId: string;
  turnId: number;
  question: string;
  lang: string;
  onListen: () => void;
  onVerdict: (data: ReplyResponse) => void;
  onNote?: (task: IslandTask) => void;
}

export function TurnBack({ bookId, turnId, question, lang, onListen, onVerdict, onNote }: TurnBackProps) {
  const { apiFetch } = useApi();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReplyResponse | null>(null);
  const path = `/books/${bookId}/reply`;

  function show(data: ReplyResponse) {
    setResult(data);
    onVerdict(data);
    if (data.memory_delta) {
      onNote?.({ id: "memory", label: "Saved to what you understand", detail: data.memory_delta.fact, status: "done" });
    }
  }

  function fail(message: string) {
    onNote?.({ id: "error", label: message, status: "error" });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      const res = await apiFetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, turn_id: turnId, lang }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      show((await res.json()) as ReplyResponse);
      setText("");
    } catch (err) {
      fail(err instanceof Error ? `That reply didn't send: ${err.message}` : "That reply didn't send.");
    } finally {
      setBusy(false);
    }
  }

  const q = indicProps(question);
  const verdict = result ? indicProps(result.verdict_text) : null;

  return (
    <section aria-label="The book asks you back" className="flex flex-col gap-3 border-t border-border pt-5">
      <p className="font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase">
        The book asks you back
      </p>
      <p
        lang={q.lang}
        className={cn("font-serif text-[1.0625rem] leading-relaxed", q.className || "italic")}
      >
        {question}
      </p>

      {!result && (
        <>
          <div className="flex justify-center py-2">
            <HoldToTalk<ReplyResponse>
              body={{ turn_id: turnId, lang }}
              onBusy={setBusy}
              onError={fail}
              onListen={onListen}
              onResult={show}
              path={path}
              state={busy ? "thinking" : "idle"}
            />
          </div>
          <form className="flex flex-col gap-2" onSubmit={submit}>
            <input
              aria-label="Type your reply"
              disabled={busy}
              onChange={(event) => setText(event.target.value)}
              placeholder="Or answer in your own words…"
              value={text}
              className="h-10 w-full rounded-lg border border-input bg-card px-3 text-[0.9rem] text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-55"
            />
            <Button type="submit" variant="quiet" busy={busy} busyLabel="Checking…" disabled={!text.trim()} className="h-10">
              Reply
            </Button>
          </form>
        </>
      )}

      {result && (
        <div className="flex flex-col gap-2.5">
          <p className="text-[0.8125rem] text-muted-foreground">
            You said: <span className="text-foreground">{result.reply}</span>
          </p>
          <GroundingChip grounding={LEVEL[result.level].tone} label={LEVEL[result.level].label} />
          <p
            lang={verdict?.lang}
            className={cn("font-serif text-[0.9375rem] leading-relaxed", verdict?.className)}
          >
            {result.verdict_text}
          </p>
        </div>
      )}
    </section>
  );
}
