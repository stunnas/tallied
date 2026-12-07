// A trophy's tile figures from core's TROPHY_GUIDE, at a level: what each trophy is and how it's earned is core's, and
// this writes it as the tile says it. The examples gallery draws each tile at its top level; a run draws it at the
// level the data file earns (packages/action/src/draw-cards.ts). It also writes what a trophy is, read aloud, which
// starts both the tile's alt text and the dashboard's. Only words and type imports, so the dashboard's browser bundle
// can use it.

import type { TrophyGuide } from "@tallied/core";
import type { TrophyTileFigures } from "../trophy-tile.tsx";
import { CARD_TITLES } from "./titles.ts";

/** What separates a trophy's levels in its levels line: "5 · 10 · 25 · 50 · 100". */
export const LEVELS_SEPARATOR = " · ";

/** A level as written: "25", "90%", or "every week" for Full Tally's top. */
export function levelText(level: number | "all", unit: "%" | undefined): string {
  if (level === "all") return "every week";
  return `${level.toLocaleString("en-US")}${unit ?? ""}`;
}

/** A trophy's levels on one line: "5 · 10 · 25 · 50 · 100", the unit once at the end ("50 · 60 · 70 · 80 · 90%"). */
export function levelsLine(guide: TrophyGuide): string | undefined {
  if (guide.levels === undefined) return undefined;
  const numbers = guide.levels.map((level) => levelText(level, undefined));
  return `${numbers.join(LEVELS_SEPARATOR)}${guide.unit ?? ""}`;
}

/**
 * A level from a levels line, read aloud with its unit: the line writes a unit once, at its end ("50 · 60 · 90%"), so
 * "60" reads "60%". A level that isn't a number ("every week") or already has the unit is left as it is.
 */
export function spokenLevel(level: string, unit: "%" | undefined): string {
  return unit === undefined || !/\d$/.test(level) ? level : `${level}${unit}`;
}

/** A trophy's top level: 5 for one with levels, 1 for one without. */
export const topLevel = (guide: TrophyGuide): 1 | 5 => (guide.levels === undefined ? 1 : 5);

/** A trophy's tile figures at `level`, under its card's title. */
export function trophyTileFigures(guide: TrophyGuide, level: number): TrophyTileFigures {
  const levels = levelsLine(guide);
  return {
    id: guide.id,
    name: guide.name,
    card: CARD_TITLES[guide.card],
    about: guide.about,
    detail: guide.detail,
    ...(guide.from === undefined ? {} : { from: guide.from }),
    ...(levels === undefined ? {} : { levels }),
    ...(guide.unit === undefined ? {} : { unit: guide.unit }),
    level,
    maxLevel: topLevel(guide),
  };
}

/** A levels line read aloud: "5, 10, 25, 50 and 100" for "5 · 10 · 25 · 50 · 100", each with its unit ("50%, 60%…"). */
function spoken(levels: string, unit: "%" | undefined): string {
  const parts = levels.split(LEVELS_SEPARATOR).map((level) => spokenLevel(level, unit));
  return parts.length < 2 ? levels : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/**
 * What a trophy is, read aloud, as its tile's alt text starts: "Full Tally, a trophy on the Activity card: Weeks with
 * activity; levels 10, 20, 30, 40 and every week". The tile adds the level it's drawn at, the dashboard its level line.
 */
export function trophyAbout(f: TrophyTileFigures): string {
  const parts = [
    `${f.name}, a trophy on the ${f.card} card: ${f.detail ?? f.about}`,
    ...(f.from === undefined ? [] : [`from ${f.from}`]),
    // Listed with commas, as a screen reader reads "·" as a word or not at all.
    ...(f.levels === undefined ? ["one level"] : [`levels ${spoken(f.levels, f.unit)}`]),
  ];
  return parts.join("; ");
}
