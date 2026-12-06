// Trophies: badges earned from what the data file publishes, over the card's year (year.ts): the 365 days ending on the
// day the file was made, from the all-groups rows and, for Many Hands and Many Projects, the per-repo rows. Two read
// beyond that: Every Month reads the twelve whole months before the current one, and Starred and Followed read the
// stars and followers as they were when the file was made. Each trophy has a card, and either five levels, drawn as
// tally strokes, or one. Each card's are in the file named for it.
//
// A trophy that reads a setting is withheld, unearned and with no value, while that setting is off:
// - timezone: every trophy read by hour of day or by day (streaks, weeks, months, weekends, weekdays), since days and
//   hours count in UTC until tallied.yml sets a time zone, and a trophy counted in the wrong zone would be wrong.
// - firstReviewTimes: Well Reviewed, which reads how long others took to first review your PRs.
//
// A trophy read from a share or a median needs MIN_SAMPLE or more of what it reads (Fast Lane and Thorough, "over 10",
// one more), or MIN_LINES lines changed, so a handful can't earn it. A trophy never names a repo.

import { SHOWN_TROPHIES } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { ACTIVITY_TROPHIES } from "./activity.ts";
import { COMMIT_STYLE_TROPHIES } from "./commit-style.ts";
import { LANGUAGE_TROPHIES } from "./languages.ts";
import { PROJECT_TROPHIES } from "./projects.ts";
import { PULL_REQUEST_TROPHIES } from "./pull-requests.ts";
import { RHYTHM_TROPHIES } from "./rhythm.ts";
import { type Definition, type TrophyCard, type TrophySetting, yearOf } from "./year.ts";

/** The most trophies a profile card shows. */
export { SHOWN_TROPHIES } from "../schema/config.ts";
export { MIN_LINES, MIN_SAMPLE, TROPHY_CARDS, type TrophyCard, type TrophySetting } from "./year.ts";

export interface Trophy {
  readonly id: string;
  readonly name: string;
  readonly card: TrophyCard;
  /** 0 when not earned; up to `maxLevel`. */
  readonly level: number;
  /** 5 for a trophy with levels, 1 for one without. */
  readonly maxLevel: number;
  /** Each level's threshold, lowest first; empty for a trophy without levels. */
  readonly thresholds: readonly number[];
  /**
   * What it's earned from: a count, a share in percent, or, for a trophy without levels, 1 or 0 (earned or not).
   * Undefined while withheld or with too little to read it from.
   */
  readonly value: number | undefined;
  /** The value the next level needs; undefined at the top level and for a trophy without levels. */
  readonly next: number | undefined;
  /** The settings that are off, so the trophy can't be earned; empty when none. */
  readonly withheld: readonly TrophySetting[];
}

const DEFINITIONS: readonly Definition[] = [
  ...ACTIVITY_TROPHIES,
  ...RHYTHM_TROPHIES,
  ...PULL_REQUEST_TROPHIES,
  ...LANGUAGE_TROPHIES,
  ...COMMIT_STYLE_TROPHIES,
  ...PROJECT_TROPHIES,
];

/** How each trophy is earned, as the examples gallery writes it (and, later, the dashboard), in TROPHY_IDS' order. */
export interface TrophyGuide {
  readonly id: string;
  readonly name: string;
  readonly card: TrophyCard;
  readonly about: string;
  /** How it's earned in full, for a trophy's page and alt text: `about` where that says it all. */
  readonly detail: string;
  /** Its five levels' thresholds, lowest first ("all": every week the year touches); undefined for one without. */
  readonly levels: readonly (number | "all")[] | undefined;
  readonly unit: "%" | undefined;
  readonly from: string | undefined;
  /** What it reads when that isn't the card's year; undefined for the year, as most do. */
  readonly span: string | undefined;
  /** The settings it reads, which must be on for it to be earned. */
  readonly needs: readonly TrophySetting[];
}

export const TROPHY_GUIDE: readonly TrophyGuide[] = DEFINITIONS.map((d) => ({
  id: d.id,
  name: d.name,
  card: d.card,
  about: d.about,
  detail: d.detail ?? d.about,
  // A fixed ladder's thresholds, or, for levels that read the year, the ones written out (the guide test checks both).
  levels: d.levels === undefined ? undefined : (d.levelsShown ?? d.levels.fixed),
  unit: d.unit,
  from: d.from,
  span: d.span,
  needs: d.needs ?? [],
}));

/** Every trophy's id, in the order cards and the dashboard list them. */
export const TROPHY_IDS: readonly string[] = DEFINITIONS.map((d) => d.id);

/** Every trophy, earned or not, in TROPHY_IDS' order. */
export function trophies(file: DataFile): Trophy[] {
  const year = yearOf(file);
  const on: Record<TrophySetting, boolean> = {
    timezone: file.timezoneSet,
    firstReviewTimes: file.settings.firstReviewTimes,
  };
  return DEFINITIONS.map((definition) => {
    const thresholds = definition.levels?.(year);
    const maxLevel = thresholds === undefined ? 1 : thresholds.length;
    const withheld = (definition.needs ?? []).filter((setting) => !on[setting]);
    const base = {
      id: definition.id,
      name: definition.name,
      card: definition.card,
      maxLevel,
      thresholds: thresholds ?? [],
      withheld,
    };
    if (withheld.length > 0) return { ...base, level: 0, value: undefined, next: undefined };
    const value = definition.measure(year);
    if (thresholds === undefined) return { ...base, level: value === 1 ? 1 : 0, value, next: undefined };
    const level = value === undefined ? 0 : thresholds.filter((threshold) => value >= threshold).length;
    return { ...base, level, value, next: thresholds[level] };
  });
}

/**
 * The trophies a profile card shows, up to `count`: those named in `picked`, in its order and each once, that are
 * earned; with none named, the earned ones with the highest levels, ties in TROPHY_IDS' order. A name that isn't a
 * trophy throws.
 */
export function shownTrophies(all: readonly Trophy[], picked?: readonly string[], count = SHOWN_TROPHIES): Trophy[] {
  const earned = all.filter((trophy) => trophy.level > 0);
  if (picked !== undefined && picked.length > 0) {
    for (const id of picked) if (!TROPHY_IDS.includes(id)) throw new Error(`"${id}" isn't a trophy`);
    return [...new Set(picked)].flatMap((id) => earned.filter((trophy) => trophy.id === id)).slice(0, count);
  }
  const order = (trophy: Trophy) => TROPHY_IDS.indexOf(trophy.id);
  return [...earned].sort((a, b) => b.level - a.level || order(a) - order(b)).slice(0, count);
}
