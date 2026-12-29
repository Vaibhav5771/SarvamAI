import type { Body } from "../scenes/SolarScene/planets";
import sheets from "./planetFacts.json" with { type: "json" };

/** What the panel tells about each, close by. Rounded figures from NASA's planetary fact sheets; moons are still being found, so
    theirs are "at least". api/planet_facts.json is a copy, which Smriti answers from (a test compares the two). */
type Sheet = { line: string; /** what it is, and how much */ figures: string[][]; facts: string[] };

export const PLANET_FACTS: Record<Body, Sheet> = sheets;
