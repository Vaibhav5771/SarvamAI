import type { IslandTask } from "@/components/kokonutui/status-island";
import type { Note } from "@/features/assistant/engine";

/** What to say when something needs saying. An error stays; the rest goes by itself. */
export const NOTES: Record<Note, Omit<IslandTask, "id">> = {
  "no-mic": { label: "No microphone was found", detail: "you can type instead", status: "error" },
  "mic-blocked": { label: "The microphone is blocked", detail: "allow it in the address bar", status: "error" },
  lost: { label: "The line dropped", detail: "tap the sphere to call again", status: "error" },
  silence: { label: "The call ended", detail: "it was quiet for a while", status: "done" },
  "no-credit": { label: "Sarvam credits are used up", status: "error" },
  "day-spent": { label: "That’s all I can say today", detail: "you can still read, and I’ll be back tomorrow", status: "error" },
  "no-answer": { label: "That didn't get through", detail: "say it again", status: "error" },
  "device-voice": { label: "Using the device voice", detail: "Sarvam's voice is unavailable", status: "done" },
};
