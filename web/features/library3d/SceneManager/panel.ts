"use client";

import { useSyncExternalStore } from "react";

/** The panel beside a book being read is this wide, in pixels. The same as its `w-96`. */
export const PANEL = 384;
const ROOM = "(min-width: 1024px) and (orientation: landscape)";

const subscribe = (tell: () => void) => {
  const mq = matchMedia(ROOM);
  mq.addEventListener("change", tell);
  return () => mq.removeEventListener("change", tell);
};

/** Is there room for it beside an open book? If not, Smriti waits in a bar under it. */
export const usePanelFits = () => useSyncExternalStore(subscribe, () => matchMedia(ROOM).matches, () => false);
