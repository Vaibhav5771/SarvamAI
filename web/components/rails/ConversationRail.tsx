"use client";

import { useCallback, useRef, useState } from "react";

import { AnswerCard, type Citation, type Grounding } from "@/components/answer/AnswerCard";
import { TurnBack } from "@/components/answer/TurnBack";
import { Button, TextLink } from "@/components/auth/fields";
import { indicProps } from "@/components/editorial/Editorial";
import { StatusIsland, type IslandTask } from "@/components/kokonutui/status-island";
import { HoldToTalk } from "@/components/voice/HoldToTalk";
import { useApi } from "@/lib/api";
import { speakWithDeviceVoice } from "@/lib/deviceSpeech";
import { cn } from "@/lib/utils";

export interface AskResponse {
  turn_id: number;
  grounding: Grounding;
  reading?: boolean;
  answer: string;
  citations: Citation[];
  turn_back: string | null;
  turn_back_audio_url?: string | null;
  audio_url: string | null;
  tts_engine: "sarvam" | "device";
  language_code: string;
}

interface Clip {
  url: string | null;
  text: string;
  lang: string;
}

interface ConversationRailProps {
  bookId: string;
  atPage: number | null;
  selectedText: string | null;
  onAnswer?: (citations: Citation[]) => void;
  /** The reader picked one of the quotes in the rail. */
  onSelectCitation?: (index: number) => void;
  activeCitation?: number;
  /** A turn or reply was saved on the server. */
  onActivity?: () => void;
}

const LANGUAGES = [
  { code: "hi-IN", label: "हिंदी" },
  { code: "mr-IN", label: "मराठी" },
  { code: "en-IN", label: "English" },
];

type Mode = "why" | "meant" | "argue";
const MODES: { value: Mode; label: string }[] = [
  { value: "why", label: "Why I wrote this" },
  { value: "meant", label: "What I meant" },
  { value: "argue", label: "Argue with me" },
];

const EYEBROW = "font-serif text-[0.6875rem] tracking-[0.14em] text-muted-foreground uppercase";

export function ConversationRail({
  bookId,
  atPage,
  selectedText,
  onAnswer,
  onSelectCitation,
  activeCitation,
  onActivity,
}: ConversationRailProps) {
  const { apiFetch } = useApi();
  const [question, setQuestion] = useState("");
  const [lang, setLang] = useState("hi-IN");
  const [mode, setMode] = useState<Mode>("meant");
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [result, setResult] = useState<AskResponse | null>(null);
  const [tasks, setTasks] = useState<IslandTask[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null); // not a mounted DOM node
  const playIdRef = useRef(0); // bumped to abandon whatever is queued

  const note = useCallback((task: IslandTask) => {
    setTasks((all) => [...all.filter((t) => t.id !== task.id), task]);
  }, []);

  const fail = useCallback(
    (message: string) => note({ id: "error", label: message, status: "error" }),
    [note],
  );

  const stopSpeaking = useCallback(() => {
    playIdRef.current += 1;
    audioRef.current?.pause();
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  }, []);

  /** Plays the clips one after another, until something else takes over. */
  const speak = useCallback(
    async (clips: Clip[]) => {
      stopSpeaking();
      const playId = playIdRef.current;
      setSpeaking(true);
      for (const clip of clips) {
        if (playId !== playIdRef.current) return;
        try {
          if (!clip.url) throw new Error("device voice");
          // Every route needs the Bearer token, so <audio src> can't fetch this.
          const res = await apiFetch(clip.url);
          if (!res.ok) throw new Error(`status ${res.status}`);
          const url = URL.createObjectURL(await res.blob());
          if (playId !== playIdRef.current) return;
          const audio = new Audio(url);
          audioRef.current = audio;
          await audio.play();
          await new Promise((resolve) => {
            audio.onended = audio.onpause = resolve;
          });
          URL.revokeObjectURL(url);
        } catch {
          if (playId !== playIdRef.current) return;
          await speakWithDeviceVoice(clip.text, clip.lang);
        }
      }
      if (playId === playIdRef.current) setSpeaking(false);
    },
    [apiFetch, stopSpeaking],
  );

  const handleResult = useCallback(
    (data: AskResponse) => {
      setResult(data);
      setTasks((all) => all.filter((t) => t.id !== "error"));
      onAnswer?.(data.citations);
      onActivity?.();
      // A deliberate degradation, not a crash: say so quietly.
      if (data.tts_engine === "device") {
        note({ id: "voice", label: "Using the device voice", detail: "Sarvam voice unavailable", status: "done" });
      }
      const clips = [{ url: data.audio_url, text: data.answer, lang: data.language_code }];
      if (data.turn_back) {
        clips.push({
          url: data.turn_back_audio_url ?? null,
          text: data.turn_back,
          lang: data.language_code,
        });
      }
      void speak(clips);
    },
    [note, onActivity, onAnswer, speak],
  );

  async function ask(event: React.FormEvent) {
    event.preventDefault();
    if (!question.trim() || loading) return;

    setLoading(true);
    setTasks((all) => all.filter((t) => t.id !== "error"));
    try {
      const res = await apiFetch(`/books/${bookId}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: question, lang, mode, at_page: atPage, selected_text: selectedText }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      handleResult((await res.json()) as AskResponse);
      setQuestion("");
    } catch (err) {
      fail(err instanceof Error ? `The book didn't answer: ${err.message}` : "The book didn't answer.");
    } finally {
      setLoading(false);
    }
  }

  const sel = selectedText ? indicProps(selectedText) : null;

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto px-5 py-6">
      <div className="flex flex-col gap-3">
        <p className={EYEBROW}>Ask in your language</p>
        <div className="flex gap-1.5" role="group" aria-label="Answer language">
          {LANGUAGES.map(({ code, label }) => (
            <button
              key={code}
              type="button"
              aria-pressed={lang === code}
              onClick={() => setLang(code)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1 text-[0.8125rem] outline-none transition-colors duration-[var(--duration-fast)]",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                code === "en-IN" ? "" : "font-indic leading-indic",
                lang === code
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-input hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <p className={EYEBROW}>Ask the author</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="What the author does">
          {MODES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1 text-[0.8125rem] outline-none transition-colors duration-[var(--duration-fast)]",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                mode === value
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-input hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {selectedText && (
        <div className="flex flex-col gap-1.5 border-l-2 border-border pl-3">
          <p className={EYEBROW}>Asking about</p>
          <p
            lang={sel?.lang}
            className={cn("line-clamp-3 font-serif text-[0.875rem] leading-relaxed text-muted-foreground italic", sel?.className)}
          >
            {selectedText}
          </p>
        </div>
      )}

      <div className="flex flex-col items-center gap-3 border-y border-border py-5">
        <HoldToTalk<AskResponse>
          body={{ lang, mode, at_page: atPage, selected_text: selectedText }}
          hint={atPage ? `You are on page ${atPage}` : undefined}
          onBusy={setLoading}
          onError={fail}
          onListen={stopSpeaking}
          onResult={handleResult}
          path={`/books/${bookId}/ask`}
          state={loading ? "thinking" : speaking ? "speaking" : "idle"}
        />
        {speaking && (
          <TextLink onClick={stopSpeaking} className="text-[0.8125rem]">
            Stop
          </TextLink>
        )}
      </div>

      <form className="flex flex-col gap-2" onSubmit={ask}>
        <label htmlFor="ask-text" className={EYEBROW}>
          Or type it
        </label>
        <input
          id="ask-text"
          disabled={loading}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="What is this page saying?"
          value={question}
          className="h-10 w-full rounded-lg border border-input bg-card px-3 text-[0.9rem] text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-55"
        />
        <Button type="submit" busy={loading} busyLabel="Asking…" disabled={!question.trim()} className="h-10">
          Ask the book
        </Button>
      </form>

      {result && (
        <AnswerCard
          answer={result.answer}
          citations={result.citations}
          grounding={result.grounding}
          reading={result.reading}
          activeCitation={activeCitation}
          onSelectCitation={onSelectCitation}
        />
      )}

      {result?.turn_back && (
        <TurnBack
          bookId={bookId}
          key={result.turn_id}
          lang={result.language_code}
          onListen={stopSpeaking}
          onNote={note}
          onVerdict={(data) => {
            onActivity?.();
            void speak([{ url: data.audio_url, text: data.verdict_text, lang: data.language_code }]);
          }}
          question={result.turn_back}
          turnId={result.turn_id}
        />
      )}

      <StatusIsland
        tasks={tasks}
        onDismiss={(id) => setTasks((all) => all.filter((t) => t.id !== id))}
      />
    </div>
  );
}
