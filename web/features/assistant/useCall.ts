"use client";

import { useEffect, useLayoutEffect, useState } from "react";

import { useApi } from "@/lib/api";
import { useLanguage } from "@/lib/useLanguage";

import { type Call, IDLE } from "./callMachine";
import { type Answer, CallEngine, type Note, type Turn, type Verdict } from "./engine";

export type Mode = "why" | "meant" | "argue";

type Options = {
  /** null in the hall, where the call is about the whole library */
  bookId: string | null;
  atPage?: number | null;
  /** where in the hall they stand; see SPOTS in api/hall_guide.py */
  spot?: string;
  /** and which planet they are close to, at the solar system */
  seeing?: string;
  /** the page is being read out to them, so "that" is what was just said */
  listening?: boolean;
  onTurn: (turn: Turn) => void;
  onNote: (note: Note) => void;
};

/** A call about the open book, or about the hall, for the page to draw. */
export function useCall({ bookId, atPage = null, spot, seeing, listening = false, onTurn, onNote }: Options) {
  const { apiFetch, apiSocket } = useApi();
  const [engine] = useState(() => new CallEngine(bookId));
  const [call, setCall] = useState<Call>(IDLE);
  const { lang, chosen, known, choose: setLang } = useLanguage();
  const [mode, setMode] = useState<Mode>("meant");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);

  useLayoutEffect(() =>
    engine.attach({
      fetch: apiFetch,
      socket: apiSocket,
      about: () => (bookId === null ? { lang, at: spot, seeing } : { lang, mode, at_page: atPage, listening }),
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

  // Wherever it was chosen: the ear of an open call has to know.
  useEffect(() => engine.speakIn(lang), [engine, lang]);

  return { engine, call, lang, chosen, known, setLang, mode, setMode, answer, verdict };
}

export type CallView = ReturnType<typeof useCall>;
