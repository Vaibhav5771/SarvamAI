"use client";

import hall from "../../data/interior.json" with { type: "json" };
import { useInteriorTextures } from "./assets";
import { GenreCabinet } from "./GenreCabinet";
import { Grounds } from "./Grounds";
import { Hall } from "./Hall";

export type InteriorSceneProps = {
  highlighted: string | null;
  /** the cabinet the reader chose last, and which of its doors they opened */
  chosen: string | null;
  door: number | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string, door: number) => void;
};

/** Scene 3 is scene 2's lobby, with its shelves made into one cabinet per genre in data/interior.json. It stands
    in scene 1's building and is drawn from the start, so the room seen through the glass is the room entered. */
export function InteriorScene({ highlighted, chosen, door, onHover, onSelect }: InteriorSceneProps) {
  const textures = useInteriorTextures();
  return (
    <>
      <Grounds textures={textures} />
      <Hall textures={textures} />
      {hall.genres.map((genre) => (
        <GenreCabinet
          key={genre.id}
          genre={genre}
          textures={textures}
          highlighted={highlighted === genre.id}
          role={chosen === null ? null : chosen === genre.id ? "chosen" : "other"}
          door={chosen === genre.id ? door : null}
          onHover={onHover}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}
