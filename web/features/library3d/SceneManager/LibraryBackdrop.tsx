"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { entrance } from "../AnimationController/entrance";
import type { Listening } from "../CameraController/InteriorCamera";
import hall from "../data/interior.json" with { type: "json" };
import { DESK } from "../scenes/AudiobookScene/screen";
import type { Printed } from "../scenes/OpenBookScene/bookPages";
import type { Turner } from "../scenes/OpenBookScene/PageTurnController";
import { HallControls } from "./HallControls";
import { PANEL, usePanelFits } from "./panel";

const LibraryCanvas = dynamic(() => import("./LibraryCanvas"), { ssr: false });

/** No WebGL, a failed download or a crash all end the same way: the still picture stays. */
class KeepPicture extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    entrance.expect(false);
    this.props.onFail();
    import("../scenes/ExteriorScene/assets").then((m) => m.forgetAssets()).catch(() => {});
    import("../scenes/InteriorScene/assets").then((m) => m.forgetInterior()).catch(() => {});
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The library behind the login pages, and the hall at /library: a still picture at once, the
    live scene over it when ready. One canvas for all of it, so walking in is one long shot. */
export function LibraryBackdrop() {
  return (
    <Suspense fallback={<div aria-hidden className="library-backdrop" />}>
      <Backdrop />
    </Suspense>
  );
}

function Backdrop() {
  const inside = usePathname() === "/library";
  const [visit, setVisit] = useState(0);
  const [wanted, setWanted] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const [door, setDoor] = useState<number | null>(null);
  const [trip, setTrip] = useState(0);
  const [arrived, setArrived] = useState(false);
  const [settled, setSettled] = useState(false); // standing still, also after the last step up to a door
  const [pointed, setPointed] = useState<number | null>(null);
  const [book, setBook] = useState<number | null>(null);
  const [pages, setPages] = useState<Printed[]>([]);
  const [spread, setSpread] = useState({ turned: 0, focus: 0 });
  const [atBook, setAtBook] = useState(false); // settled down to read the book in hand
  const [listening, setListening] = useState<Listening>(null);
  const fits = usePanelFits();
  const turner = useRef<Turner | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [looked, setLooked] = useState(false);

  useEffect(() => {
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saver) return;
    // The form comes first: start the 3D download once the page has settled.
    if (!("requestIdleCallback" in window)) {
      const t = setTimeout(() => setWanted(true), 400);
      return () => clearTimeout(t);
    }
    const id = requestIdleCallback(() => setWanted(true), { timeout: 1500 });
    return () => cancelIdleCallback(id);
  }, []);

  // Signing in waits a moment for a scene that is on its way, never for one that isn't.
  // Runs again when a hidden page is shown.
  useLayoutEffect(() => {
    entrance.expect(wanted);
    return () => entrance.expect(false);
  }, [wanted]);

  // Every visit to the hall starts at the entrance.
  useLayoutEffect(
    () => () => {
      setTarget(null);
      setDoor(null);
      setTrip(0);
      setArrived(false);
      setSettled(false);
      setPointed(null);
      setBook(null);
      setHovered(null);
      setListening(null);
    },
    [inside],
  );

  // Next hides this page instead of removing it, and a hidden canvas gives up its
  // graphics memory for good. A new key brings a new canvas when the reader returns.
  useLayoutEffect(
    () => () => {
      setDrawn(false);
      setFailed(false);
      setVisit((v) => v + 1);
    },
    [],
  );

  // Choosing the genre they already stand at counts too: it shuts the door and steps back to the whole cabinet.
  const walkTo = useCallback(
    (id: string | null) => {
      if (id !== target) setArrived(false);
      setDoor(null);
      setSettled(false);
      setPointed(null);
      setBook(null);
      setHovered(null);
      setTarget(id);
      setTrip((t) => t + 1);
    },
    [target],
  );
  // One door stands open at a time, and the reader steps up to it.
  const openDoor = useCallback((at: number) => {
    setHovered(null);
    setSettled(false);
    setPointed(null);
    setBook(null);
    setDoor(at);
    setTrip((t) => t + 1);
  }, []);
  // A click on a cabinet brings the reader to it; once there, a click opens the door it lands on.
  const onSelect = useCallback(
    (id: string, at: number) => {
      if (listening) return; // they are sitting down
      if (id === DESK && id === target && book === null) {
        if (arrived) setListening("in");
      } else if (book !== null) setBook(null); // a click past the book in hand puts it back
      else if (id !== target) walkTo(id);
      else if (arrived) openDoor(at);
    },
    [target, arrived, book, listening, walkTo, openDoor],
  );
  const onListen = useCallback(() => {
    setHovered(null);
    setListening("in");
  }, []);
  const onWorn = useCallback(() => setListening("on"), []);
  const onLeave = useCallback(() => setListening((l) => l && "out"), []);
  // Up from the chair, they walk away from it.
  const onStood = useCallback(() => {
    setListening(null);
    walkTo(null);
  }, [walkTo]);
  const onPick = useCallback((id: number) => {
    setPointed(null);
    setPages([]);
    setSpread({ turned: 0, focus: 0 });
    setBook(id);
  }, []);
  const onPutBack = useCallback(() => setBook(null), []);
  const onTurned = useCallback((turned: number, focus: number) => setSpread({ turned, focus }), []);
  const onStep = useCallback((way: 1 | -1) => turner.current?.step(way), []);
  const onGo = useCallback((page: number) => turner.current?.goTo(page), []);
  const onArrive = useCallback(() => {
    setArrived(true);
    setSettled(true);
  }, []);
  const onLook = useCallback(() => setLooked(true), []);

  const highlighted = inside && !listening && (hovered !== target || (hovered === DESK && arrived)) && book === null ? hovered : null;
  const reading = settled && door !== null && book === null;

  return (
    <>
      <div
        aria-hidden
        data-drawn={drawn}
        className={cn("library-backdrop", inside && (hovered ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"))}
        style={inside ? { pointerEvents: "auto", background: "oklch(0.16 0.008 70)" } : undefined}
      >
        <div className="library-canvas">
          {(wanted || inside) && ( // in the hall the scene is the page, so it never waits
            <KeepPicture key={visit} onFail={() => setFailed(true)}>
              <LibraryCanvas
                inside={inside}
                target={hall.genres.find((g) => g.id === target) ?? null}
                desk={target === DESK}
                atDesk={target === DESK && arrived}
                listening={listening}
                onWorn={onWorn}
                onStood={onStood}
                trip={trip}
                highlighted={highlighted}
                door={door}
                reading={reading}
                pointed={pointed}
                book={book}
                open={{ pages, turner, aside: atBook && fits ? PANEL : 0, onTurned }}
                onHover={setHovered}
                onSelect={onSelect}
                onPoint={setPointed}
                onPick={onPick}
                onArrive={onArrive}
                onLook={onLook}
                onDrawn={() => setDrawn(true)}
                onLost={() => setDrawn(false)}
              />
            </KeepPicture>
          )}
        </div>
      </div>
      {inside && (
        <HallControls
          state={failed ? "failed" : drawn ? "ready" : "loading"}
          at={target}
          door={door}
          arrived={arrived}
          hint={!looked && trip === 0}
          reading={settled && door !== null}
          book={book}
          listening={listening}
          onListen={onListen}
          onLeave={onLeave}
          onHover={setHovered}
          onChoose={walkTo}
          onOpen={openDoor}
          onPoint={setPointed}
          onPick={onPick}
          onPutBack={onPutBack}
          atBook={atBook}
          open={{ ...spread, onPages: setPages, onStep, onGo, onReading: setAtBook }}
        />
      )}
    </>
  );
}
