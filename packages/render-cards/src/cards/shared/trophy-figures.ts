// A trophy's tile figures from core's TROPHY_GUIDE, at a level: what each trophy is and how it's earned is core's, and
// this writes it as the tile says it. The examples gallery draws each tile at its top level; a run draws it at the
// level the data file earns (packages/action/src/draw-cards.ts), and the dashboard labels it the same way. Only words
// and type imports, so the dashboard's browser bundle can use it.

import type { TrophyGuide } from "@tallied/core";
import type { TrophyTileFigures } from "../trophy-tile.tsx";
import { CARD_TITLES } from "./titles.ts";

/** A level as written: "25", "90%", or "every week" for Full Tally's top. */
export function levelText(level: number | "all", unit: "%" | undefined): string {
  if (level === "all") return "every week";
  return `${level.toLocaleString("en-US")}${unit ?? ""}`;
}

/** A trophy's levels on one line: "5 · 10 · 25 · 50 · 100", the unit once at the end ("50 · 60 · 70 · 80 · 90%"). */
export function levelsLine(guide: TrophyGuide): string | undefined {
  if (guide.levels === undefined) return undefined;
  const numbers = guide.levels.map((level) => levelText(level, undefined));
  return `${numbers.join(" · ")}${guide.unit ?? ""}`;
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
    level,
    maxLevel: topLevel(guide),
  };
}

/** A trophy's level as the dashboard's badge says it: "Level 4 of 5", "Earned", or "Not yet". */
export function levelLabel(level: number, maxLevel: number): string {
  if (level === 0) return "Not yet";
  return maxLevel === 1 ? "Earned" : `Level ${level} of ${maxLevel}`;
}
