"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { entrance } from "../AnimationController/entrance";
import type { Listening } from "../CameraController/InteriorCamera";
import { type DeskBook, stageOf } from "@/features/uploads/state";
import { useOwnBooks } from "@/features/uploads/useOwnBooks";

import { cabinetOf, FRONT_DESK, MINE, SOLAR } from "../data/cabinets";
import { deskOf, DESKS } from "../scenes/AudiobookScene/screen";
import type { Upload } from "../scenes/InteriorScene/books";
import { placeOf, spotOf } from "../scenes/InteriorScene/guide";
import type { Printed } from "../scenes/OpenBookScene/bookPages";
import type { Turner } from "../scenes/OpenBookScene/PageTurnController";
import { Solar } from "../scenes/SolarScene/solar";
import { HallControls } from "./HallControls";
import { opening } from "./opening";
import { PANEL, usePanelFits } from "./panel";

const LibraryCanvas = dynamic(() => import("./LibraryCanvas"), { ssr: false });
const LibraryGuide = dynamic(() => import("./LibraryGuide"), { ssr: false });

/** No WebGL, a failed download or a crash all end the same way: the still picture stays. */
class KeepPicture extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    entrance.expect(false);
    this.props.onFail();
    opening.forget();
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

const NONE: Upload[] = [];
/** A book from a cabinet, on its way to be listened to: its number, and the page it lay open at (null: where they left off). */
export type ToHear = { id: number; page: number | null };
const HOME = 2600; // milliseconds: more than a book takes to shut and go back to its shelf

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
  const [toHear, setToHear] = useState<ToHear | null>(null); // the tablet opens at this book
  const [skipping, setSkipping] = useState(false); // straight to the tablet, without the walk and the chair
  const [solar] = useState(() => new Solar());
  const fits = usePanelFits();
  const turner = useRef<Turner | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [looked, setLooked] = useState(false);
  const { books, refresh } = useOwnBooks(inside);
  const own = books ?? NONE;
  const [brought, setBrought] = useState<DeskBook | null>(null); // the book on the front desk
  const [come, setCome] = useState(false); // Smriti has left her stand and floats beside the reader
  const [wantedHere, setWantedHere] = useState(true); // false once she was sent back to her stand, until she is called
  const floating = useRef<HTMLDivElement>(null);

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
      setToHear(null);
      setSkipping(false);
      setCome(false);
      setWantedHere(true);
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
      setToHear(null);
      setSkipping(false);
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
      if (listening || target === SOLAR) return; // they are sitting down, or have the planets in their hands
      if (deskOf(id) !== null && id === target && book === null) {
        if (arrived) setListening("in");
      } else if (book !== null) setBook(null); // a click past the book in hand puts it back
      else if (id !== target) walkTo(id);
      else if (arrived) openDoor(at);
    },
    [target, arrived, book, listening, walkTo, openDoor],
  );
  // The book goes back to its place first, and is gone from there.
  const onRemoved = useCallback(() => {
    setBook(null);
    setPointed(null);
    setTimeout(refresh, HOME);
  }, [refresh]);
  const onShelf = useCallback(() => walkTo(MINE.id), [walkTo]);
  const onTablets = useCallback(() => walkTo(DESKS[0].id), [walkTo]);
  const onListen = useCallback(() => {
    setHovered(null);
    setListening("in");
  }, []);
  // From the book in their hands: it goes back to its shelf, and they walk to a tablet and sit down without another click.
  const onHear = useCallback(
    (book: ToHear) => {
      walkTo(DESKS[0].id);
      setToHear(book);
    },
    [walkTo],
  );
  const onSkip = useCallback(() => setSkipping(true), []);
  const onWorn = useCallback(() => {
    setListening("on");
    setSkipping(false);
  }, []);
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
    if (toHear) setListening("in");
  }, [toHear]);
  // Smriti walks them there; every door stays shut, as with the buttons.
  const onGuided = useCallback((spot: string) => walkTo(spot === "entrance" ? null : spot === "audiobooks" ? DESKS[0].id : spot), [walkTo]);
  // At the solar system she does what she was asked there, and from anywhere else she takes them to it first.
  const onWish = useCallback((what: string) => solar.wish(what), [solar]);
  const onCome = useCallback(() => setCome(true), []);
  const onCall = useCallback(() => setWantedHere(true), []);
  const onDismiss = useCallback(() => {
    setWantedHere(false);
    setCome(false);
  }, []);
  const floatsAt = useCallback(() => floating.current?.getBoundingClientRect() ?? null, []);
  const onLook = useCallback(() => setLooked(true), []);

  const highlighted = inside && !listening && target !== SOLAR && (hovered !== target || (deskOf(hovered) !== null && arrived)) && book === null ? hovered : null;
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
                target={cabinetOf(target)}
                desk={deskOf(target)}
                atDesk={deskOf(target) !== null && arrived}
                atFront={target === FRONT_DESK}
                brought={brought}
                atSolar={target === SOLAR}
                solarHere={target === SOLAR && arrived}
                solar={solar}
                listening={listening}
                skipping={skipping}
                onWorn={onWorn}
                onStood={onStood}
                trip={trip}
                highlighted={highlighted}
                door={door}
                reading={reading}
                pointed={pointed}
                book={book}
                own={own}
                guide={{ wanted: inside && drawn && wantedHere, goal: floatsAt, onCome, onCall }}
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
      {inside && !failed && (
        <LibraryGuide globe={floating} here={come} onStand={!wantedHere} onCall={onCall} onDismiss={onDismiss} spot={spotOf(target)} onGo={onGuided} onWish={onWish} solar={solar} place={placeOf({ target, door, book, arrived, settled, desk: stageOf(brought), empty: books?.length === 0 })} away={!!listening || !!toHear || atBook || (book !== null && !fits)} />
      )}
      {inside && (
        <HallControls
          state={failed ? "failed" : drawn ? "ready" : "loading"}
          at={target}
          door={door}
          arrived={arrived}
          hint={!looked && trip === 0}
          reading={settled && door !== null}
          book={book}
          own={own}
          onBook={setBrought}
          onSaved={refresh}
          onRemoved={onRemoved}
          onShelf={onShelf}
          onTablets={onTablets}
          solar={solar}
          listening={listening}
          toHear={toHear}
          onSkip={onSkip}
          onListen={onListen}
          onLeave={onLeave}
          onHover={setHovered}
          onChoose={walkTo}
          onOpen={openDoor}
          onPoint={setPointed}
          onPick={onPick}
          onPutBack={onPutBack}
          atBook={atBook}
          open={{ ...spread, onPages: setPages, onStep, onGo, onReading: setAtBook, onHear }}
        />
      )}
    </>
  );
}
