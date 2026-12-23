"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import AITextLoading from "@/components/kokonutui/ai-text-loading";
import AI_Voice from "@/components/kokonutui/ai-voice";
import { useApi } from "@/lib/api";

// REST STT caps at 30s regardless; stopping well before that keeps the
// round trip fast and retrieval sharp (shorter questions retrieve better).
const MAX_RECORD_SECONDS = 20;

/** The four voice states of spec 0001. The mic is the only thing that shows
 *  them, and every state carries a label so none rests on colour alone. */
export type VoiceState = "idle" | "recording" | "thinking" | "speaking";

const LABEL: Record<VoiceState, string> = {
  idle: "Hold to ask",
  recording: "Listening",
  thinking: "Reading the book",
  speaking: "Answering",
};

const THINKING_LINES = ["Reading the book", "Finding the page", "Checking the text"];

interface HoldToTalkProps<T> {
  path: string;
  /** What the rail is doing while the mic itself is not recording. */
  state?: Exclude<VoiceState, "recording">;
  hint?: string;
  /** Sent alongside the audio. */
  body: Record<string, unknown>;
  /** The user started speaking, so anything playing should stop. */
  onListen: () => void;
  onBusy: (busy: boolean) => void;
  onResult: (data: T) => void;
  onError: (message: string) => void;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function HoldToTalk<T>({
  path,
  state = "idle",
  hint,
  body,
  onListen,
  onBusy,
  onResult,
  onError,
}: HoldToTalkProps<T>) {
  const { apiFetch } = useApi();
  const [level, setLevel] = useState<number | undefined>(undefined);
  const [recording, setRecording] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  // False once the button is released, so a mic that opens late is closed again.
  const wantedRef = useRef(false);
  const cleanupRef = useRef<() => void>(() => undefined);

  const send = useCallback(
    async (blob: Blob, duration: number) => {
      onBusy(true);
      try {
        const audio = await blobToBase64(blob);
        const res = await apiFetch(path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, audio, duration_s: duration }),
        });
        if (!res.ok) throw new Error(`status ${res.status}`);
        onResult((await res.json()) as T);
      } catch (err) {
        onError(err instanceof Error ? err.message : String(err));
      } finally {
        onBusy(false);
      }
    },
    [apiFetch, body, onBusy, onError, onResult, path],
  );

  const handleListeningChange = useCallback(
    async (listening: boolean) => {
      wantedRef.current = listening;
      setRecording(listening);
      if (!listening) return;
      onListen();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const stopTracks = () => stream.getTracks().forEach((track) => track.stop());
        if (!wantedRef.current || recorderRef.current) {
          stopTracks();
          return;
        }

        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        recorderRef.current = recorder;
        recorder.start();
        const startedAt = performance.now();

        // A real waveform, measured from the mic, not the simulated one.
        const audioCtx = new AudioContext();
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        audioCtx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        let frame = 0;
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sumSquares = 0;
          for (const sample of data) {
            const centered = (sample - 128) / 128;
            sumSquares += centered * centered;
          }
          setLevel(Math.min(1, Math.sqrt(sumSquares / data.length) * 4));
          frame = requestAnimationFrame(tick);
        };
        tick();

        cleanupRef.current = () => {
          cancelAnimationFrame(frame);
          setLevel(undefined);
          stopTracks();
          audioCtx.close().catch(() => undefined);
        };
        recorder.addEventListener("stop", () => {
          const blob = new Blob(chunks, { type: "audio/webm" });
          const duration = (performance.now() - startedAt) / 1000;
          if (blob.size === 0 || duration < 0.5) {
            onError("Hold the button while you speak.");
            return;
          }
          void send(blob, duration);
        });
      } catch (err) {
        setRecording(false);
        onError(
          err instanceof Error
            ? `The microphone didn't open: ${err.message}`
            : "The microphone didn't open.",
        );
      }
    },
    [onError, onListen, send],
  );

  const handleStop = useCallback(() => {
    setRecording(false);
    const recorder = recorderRef.current;
    if (!recorder) return;
    recorderRef.current = null;
    recorder.stop();
    cleanupRef.current();
  }, []);

  // Leaving the page mid recording must not leave the mic on.
  useEffect(
    () => () => {
      wantedRef.current = false;
      cleanupRef.current();
    },
    [],
  );

  const shown: VoiceState = recording ? "recording" : state;

  return (
    <div className="flex flex-col items-center gap-1">
      <AI_Voice
        demo={false}
        hold
        level={level}
        maxSeconds={MAX_RECORD_SECONDS}
        onListeningChange={handleListeningChange}
        onStop={handleStop}
      />
      {/* The state in words, so the page reads correctly with the sound off. */}
      <div aria-live="polite" className="flex min-h-5 items-center text-[0.8125rem] font-medium text-foreground">
        {shown === "thinking" ? (
          <AITextLoading texts={THINKING_LINES} className="text-[0.8125rem] font-medium" interval={1600} />
        ) : (
          <span className={shown === "recording" ? "text-recording" : undefined}>{LABEL[shown]}</span>
        )}
      </div>
      {hint && shown === "idle" && <p className="text-center text-[0.78rem] text-muted-foreground">{hint}</p>}
    </div>
  );
}
