"use client";

import { useCallback, useLayoutEffect, useState } from "react";

import { useApi } from "@/lib/api";

import { type Call, IDLE } from "./callMachine";
import { type Answer, CallEngine, type Note, type Turn, type Verdict } from "./engine";

export type Mode = "why" | "meant" | "argue";
export const LANGUAGES = [
  { code: "hi-IN", label: "हिंदी", name: "Hindi" },
  { code: "mr-IN", label: "मराठी", name: "Marathi" },
  { code: "en-IN", label: "English", name: "English" },
];
const KEPT_LANGUAGE = "smriti:language";

type Options = {
  /** null in the hall, where the call is about the whole library */
  bookId: string | null;
  atPage?: number | null;
  /** where in the hall they stand; see SPOTS in api/hall_guide.py */
  spot?: string;
  /** the page is being read out to them, so "that" is what was just said */
  listening?: boolean;
  onTurn: (turn: Turn) => void;
  onNote: (note: Note) => void;
};

/** A call about the open book, or about the hall, for the page to draw. */
export function useCall({ bookId, atPage = null, spot, listening = false, onTurn, onNote }: Options) {
  const { apiFetch, apiSocket } = useApi();
  const [engine] = useState(() => new CallEngine(bookId));
  const [call, setCall] = useState<Call>(IDLE);
  const [lang, setLangState] = useState(bookId === null ? "en-IN" : "hi-IN");
  const [mode, setMode] = useState<Mode>("meant");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);

  useLayoutEffect(() =>
    engine.attach({
      fetch: apiFetch,
      socket: apiSocket,
      about: () => (bookId === null ? { lang, at: spot } : { lang, mode, at_page: atPage, listening }),
      onTurn: (turn) => {
        if (turn.kind === "question") {
          setAnswer(turn);
          setVerdict(null);
        } else if (turn.kind === "reply") setVerdict(turn);
        onTurn(turn);
      },
      onNote,
    }),
  );

  useLayoutEffect(() => engine.watch(setCall), [engine]);

  // Also when Next only hides this page: the microphone must not stay open behind another one.
  useLayoutEffect(() => () => engine.end(), [engine]);

  /** Take up the language chosen last, here or in another call. */
  const recall = useCallback(() => {
    const kept = localStorage.getItem(KEPT_LANGUAGE);
    if (LANGUAGES.some((l) => l.code === kept)) setLangState(kept!);
  }, []);
  // The server can't know it, so it is read once the page is in the browser.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useLayoutEffect(recall, [recall]);

  const setLang = useCallback(
    (code: string) => {
      setLangState(code);
      localStorage.setItem(KEPT_LANGUAGE, code);
      engine.speakIn(code);
    },
    [engine],
  );

  return { engine, call, lang, setLang, recall, mode, setMode, answer, verdict };
}

export type CallView = ReturnType<typeof useCall>;
