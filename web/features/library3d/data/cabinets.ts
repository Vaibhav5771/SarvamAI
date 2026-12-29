import hall from "./interior.json" with { type: "json" };

export type Genre = (typeof hall.genres)[number];

/** The reader's own cabinet, right of Mystery. It is no genre: the bake, the lists of titles and the API's shelves don't know it. */
export const MINE: Genre = hall.mine;
export const GENRES: Genre[] = hall.genres;
/** Everything with doors in the hall. */
export const CABINETS: Genre[] = [...GENRES, MINE];
export const cabinetOf = (id: string | null) => CABINETS.find((c) => c.id === id) ?? null;

/** What the hall's state calls the front desk. Here, not beside the desk's own numbers: the login page loads this, and no three.js. */
export const FRONT_DESK = "frontdesk";
/** And the table with the solar system. */
export const SOLAR = "solar";
