"use client";

import type { Listening } from "../../CameraController/InteriorCamera";
import hall from "../../data/interior.json" with { type: "json" };
import { AudiobookScene } from "../AudiobookScene/AudiobookScene";
import { DESK } from "../AudiobookScene/screen";
import type { Reading } from "../OpenBookScene/OpenBookScene";
import { useInteriorTextures } from "./assets";
import { GenreCabinet } from "./GenreCabinet";
import { Grounds } from "./Grounds";
import { Hall } from "./Hall";

export type InteriorSceneProps = {
  highlighted: string | null;
  /** the reader is on the way to the listening desk, or stands at it; and what they do there */
  desk: boolean;
  atDesk: boolean;
  listening: Listening;
  onWorn: () => void;
  /** the cabinet the reader chose last, and which of its doors they opened */
  chosen: string | null;
  door: number | null;
  /** they stand before that door; the book they point at there, and the one they took out */
  reading: boolean;
  pointed: number | null;
  book: number | null;
  /** what is printed in it, and how its pages are turned */
  open: Reading;
  onHover: (id: string | null) => void;
  onSelect: (id: string, door: number) => void;
  onPoint: (book: number | null) => void;
  onPick: (book: number) => void;
};

/** Scene 3 is scene 2's lobby, with its shelves made into one cabinet per genre in data/interior.json. It stands
    in scene 1's building and is drawn from the start, so the room seen through the glass is the room entered. */
export function InteriorScene({ highlighted, desk, atDesk, listening, onWorn, chosen, door, reading, pointed, book, open, onHover, onSelect, onPoint, onPick }: InteriorSceneProps) {
  const textures = useInteriorTextures();
  return (
    <>
      <Grounds textures={textures} />
      <Hall textures={textures} />
      <AudiobookScene textures={textures} highlighted={highlighted === DESK} near={desk} arrived={atDesk} listening={listening} onHover={onHover} onSelect={onSelect} onWorn={onWorn} />
      {hall.genres.map((genre) => (
        <GenreCabinet
          key={genre.id}
          genre={genre}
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
