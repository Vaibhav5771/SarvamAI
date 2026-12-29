"use client";

import type { Listening } from "../../CameraController/InteriorCamera";
import { CABINETS, FRONT_DESK, MINE, SOLAR } from "../../data/cabinets";
import type { DeskBook } from "@/features/uploads/state";

import { AudiobookScene } from "../AudiobookScene/AudiobookScene";
import { FrontDeskScene } from "../FrontDeskScene/FrontDeskScene";
import type { Reading } from "../OpenBookScene/OpenBookScene";
import type { Solar } from "../SolarScene/solar";
import { SolarTable } from "../SolarScene/SolarTable";
import { useInteriorTextures } from "./assets";
import type { Upload } from "./books";
import { GenreCabinet } from "./GenreCabinet";
import { Grounds } from "./Grounds";
import { type Guide, GuideStand } from "./GuideStand";
import { Hall } from "./Hall";
import { Portraits } from "./PortraitFrame";

export type InteriorSceneProps = {
  highlighted: string | null;
  /** the listening desk the reader is on the way to, or stands at; and what they do there */
  desk: number | null;
  atDesk: boolean;
  listening: Listening;
  skipping: boolean;
  onWorn: () => void;
  /** they chose the front desk; and the book they are bringing there */
  atFront: boolean;
  brought: DeskBook | null;
  /** they chose the solar system; and they are there. What it shows is kept in `solar` */
  atSolar: boolean;
  solarHere: boolean;
  solar: Solar;
  /** the cabinet the reader chose last, and which of its doors they opened */
  chosen: string | null;
  door: number | null;
  /** they stand before that door; the book they point at there, and the one they took out */
  reading: boolean;
  pointed: number | null;
  book: number | null;
  /** the reader's own books, on My Shelf */
  own: Upload[];
  /** what is printed in it, and how its pages are turned */
  open: Reading;
  /** Smriti on her stand by the doors, and how she comes to the reader */
  guide: Guide;
  onHover: (id: string | null) => void;
  onSelect: (id: string, door: number) => void;
  onPoint: (book: number | null) => void;
  onPick: (book: number) => void;
};

/** Scene 3 is scene 2's lobby, with its shelves made into one cabinet per genre in data/interior.json. It stands
    in scene 1's building and is drawn from the start, so the room seen through the glass is the room entered. */
export function InteriorScene({ highlighted, desk, atDesk, listening, skipping, onWorn, atFront, brought, atSolar, solarHere, solar, chosen, door, reading, pointed, book, own, open, guide, onHover, onSelect, onPoint, onPick }: InteriorSceneProps) {
  const textures = useInteriorTextures();
  return (
    <>
      <Grounds textures={textures} />
      <Hall textures={textures} />
      <Portraits textures={textures} />
      <SolarTable textures={textures} solar={solar} here={solarHere} chosen={atSolar} highlighted={highlighted === SOLAR} onHover={onHover} onSelect={onSelect} />
      <GuideStand textures={textures} onHover={onHover} {...guide} />
      <AudiobookScene textures={textures} highlighted={highlighted} desk={desk} arrived={atDesk} listening={listening} skipping={skipping} onHover={onHover} onSelect={onSelect} onWorn={onWorn} />
      <FrontDeskScene textures={textures} highlighted={highlighted === FRONT_DESK} chosen={atFront} book={brought} onHover={onHover} onSelect={onSelect} />
      {CABINETS.map((genre) => (
        <GenreCabinet
          key={genre.id}
          genre={genre}
          own={genre === MINE ? own : undefined}
          textures={textures}
          highlighted={highlighted === genre.id}
          role={chosen === null ? null : chosen === genre.id ? "chosen" : "other"}
          door={chosen === genre.id ? door : null}
          reading={chosen === genre.id && reading}
          pointed={chosen === genre.id ? pointed : null}
          book={chosen === genre.id ? book : null}
          open={open}
          onHover={onHover}
          onSelect={onSelect}
          onPoint={onPoint}
          onPick={onPick}
        />
      ))}
    </>
  );
}
