/** A call as plain data: what is going on, and what has to be done about each thing
    that happens. No React, no sound and no network, so every turn of it can be tested. */

export type Phase = "idle" | "connecting" | "listening" | "hearing" | "thinking" | "speaking";

export type Call = {
  phase: Phase;
  /** a microphone is open; typed questions work without one */
  live: boolean;
  muted: boolean;
  /** what the reader is saying, as it is heard */
  heard: string;
  /** what was last sent to be answered */
  asked: string;
  /** what is being said aloud, to know its echo from the reader */
  saying: string;
  /** the voice is turned down, as the reader may be about to speak */
  ducked: boolean;
};

export type CallEvent =
  | { type: "start" | "ready" | "speech_start" | "speech_end" | "nothing" | "said" | "failed" | "mute" | "unmute" | "hush" | "end" }
  | { type: "partial" | "final" | "typed" | "answered" | "tell"; text: string };

export type Effect = { do: "duck" | "unduck" | "stop" | "abort" | "hangup" } | { do: "ask"; text: string };

export const IDLE: Call = { phase: "idle", live: false, muted: false, heard: "", asked: "", saying: "", ducked: false };

const words = (s: string) => s.toLowerCase().normalize("NFC").split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/** Did the microphone only pick up our own voice? Most of its words are ones being said;
    the last may be cut short, as a caption often is. */
export function isEcho(heard: string, saying: string): boolean {
  const said = words(saying);
  const got = words(heard);
  const ours = got.filter((w) => said.some((s) => s.startsWith(w))).length;
  return got.length > 0 && ours / got.length >= 0.6;
}

const joined = (a: string, b: string) => (a && b ? `${a} ${b}` : a || b);

export function step(call: Call, event: CallEvent): [Call, Effect[]] {
  const rest: Phase = call.live ? "listening" : "idle";
  const same: [Call, Effect[]] = [call, []];
  const ask = (text: string, ...first: Effect[]): [Call, Effect[]] => [
    { ...call, phase: "thinking", heard: "", asked: text, saying: "", ducked: false },
    [...first, { do: "ask", text }],
  ];

  switch (event.type) {
    case "start":
      return call.live ? same : [{ ...IDLE, phase: "connecting", live: true }, []];
    case "ready":
      return call.phase === "connecting" ? [{ ...call, phase: "listening" }, []] : same;
    case "end":
      return [IDLE, [{ do: "abort" }, { do: "stop" }, { do: "hangup" }]];

    case "mute":
      // Half a sentence is dropped: they turned away from us.
      if (!call.live) return same;
      return [{ ...call, muted: true, heard: "", phase: call.phase === "hearing" ? "listening" : call.phase, ducked: false }, call.ducked ? [{ do: "unduck" }] : []];
    case "unmute":
      return [{ ...call, muted: false }, []];

    case "speech_start":
      if (!call.live || call.muted) return same;
      if (call.phase === "speaking") return [{ ...call, ducked: true }, [{ do: "duck" }]];
      return call.phase === "listening" ? [{ ...call, phase: "hearing", heard: "", asked: "" }, []] : same;

    case "partial": {
      if (!call.live || call.muted || !event.text.trim()) return same;
      if (call.phase === "speaking") {
        if (isEcho(event.text, call.saying)) return same;
        return [{ ...call, phase: "hearing", heard: event.text, asked: "", saying: "", ducked: false }, [{ do: "stop" }]];
      }
      // They went on speaking: what was sent was only the first half.
      if (call.phase === "thinking") return [{ ...call, phase: "hearing", heard: event.text }, [{ do: "abort" }]];
      if (call.phase === "listening") return [{ ...call, phase: "hearing", heard: event.text, asked: "" }, []];
      return call.phase === "hearing" ? [{ ...call, heard: event.text }, []] : same;
    }

    case "speech_end":
      if (call.phase === "speaking" && call.ducked) return [{ ...call, ducked: false }, [{ do: "unduck" }]];
      return call.phase === "hearing" && !call.heard && !call.asked ? [{ ...call, phase: rest }, []] : same;

    case "final": {
      if (!call.live || call.muted) return same;
      const text = event.text.trim();
      if (call.phase === "speaking") {
        if (text && !isEcho(text, call.saying)) return ask(text, { do: "stop" });
        return call.ducked ? [{ ...call, ducked: false }, [{ do: "unduck" }]] : same;
      }
      if (call.phase === "thinking") return text ? ask(joined(call.asked, text), { do: "abort" }) : same;
      if (call.phase !== "hearing" && call.phase !== "listening") return same;
      const whole = joined(call.phase === "hearing" ? call.asked : "", text);
      return whole ? ask(whole) : [{ ...call, phase: rest, heard: "" }, []];
    }

    case "typed":
      return event.text.trim() ? ask(event.text.trim(), { do: "abort" }, { do: "stop" }) : same;

    case "answered":
      return call.phase === "thinking" ? [{ ...call, phase: "speaking", saying: event.text }, []] : same;
    case "tell": // something nobody asked for: never over the reader, or in place of their answer
      return call.phase === "idle" || call.phase === "listening" ? [{ ...call, phase: "speaking", saying: event.text, asked: "" }, []] : same;
    case "nothing":
    case "failed":
      return call.phase === "thinking" ? [{ ...call, phase: rest, asked: "" }, []] : same;
    case "hush": // a tap instead of a word
      return call.phase === "speaking" ? [{ ...call, phase: rest, saying: "", asked: "", ducked: false }, [{ do: "stop" }]] : same;
    case "said":
      return call.phase === "speaking" ? [{ ...call, phase: rest, saying: "", asked: "", ducked: false }, call.ducked ? [{ do: "unduck" }] : []] : same;
  }
}
