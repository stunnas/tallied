// What every trophy reads: the card's year (cards/year.ts's pastYear), with the metrics
// several trophies share worked out at most once, and the shape of a trophy's definition.

import { medianBin } from "../bins.ts";
import { pastYear } from "../cards/year.ts";
import type { LanguageLineCount } from "../languages/language-lines.ts";
import { sumLanguageLines } from "../languages/language-lines.ts";
import { type PrFlowMetric, prFlow, type ReviewDepthMetric, reviewDepth } from "../metrics/pr-and-review.ts";
import { type Releases, releases, type TestShare, testShare } from "../metrics/reach-and-life.ts";
import { type CountBin, inSpan, isActive, type Row, rowsIn } from "../metrics/scope.ts";
import {
  type CommitStyleSummary,
  commitStyle,
  type Sessions,
  type Streaks,
  sessions,
  streaks,
  type TimePatterns,
  timePatterns,
} from "../metrics/time-and-style.ts";
import type { DataFile } from "../schema/data-file.ts";

/** The card whose figure earns a trophy, in the order cards show them. */
export const TROPHY_CARDS = ["activity", "rhythm", "pull-requests", "languages", "commit-style", "projects"] as const;
export type TrophyCard = (typeof TROPHY_CARDS)[number];

/**
 * A setting a trophy reads, which must be on for it to be earned. Any trophy read by hour of day or by day must list
 * "timezone": until tallied.yml sets one, days and hours count in UTC.
 */
export type TrophySetting = "timezone" | "firstReviewTimes";

/** The fewest commits, merges, reviews or first reviews a share or median is read from; "over" means one more. */
export const MIN_SAMPLE = 10;

/** The fewest lines changed a share of lines is read from. */
export const MIN_LINES = 1000;

/** The least a sampled trophy reads from, as the guide writes it. */
export const COMMITS_FROM = `${MIN_SAMPLE} commits or more`;
export const LINES_FROM = `${MIN_LINES.toLocaleString("en-US")} lines changed or more`;

export interface Year {
  readonly file: DataFile;
  readonly from: string;
  readonly to: string;
  /** The all-groups rows in the year. */
  readonly rows: readonly Row[];
  /** The days in the year with any activity. */
  readonly active: ReadonlySet<string>;
  readonly style: CommitStyleSummary;
  readonly patterns: TimePatterns;
  readonly sessions: Sessions;
  readonly streaks: Streaks;
  readonly flow: PrFlowMetric;
  readonly depth: ReviewDepthMetric;
  readonly releases: Releases;
  readonly testShare: TestShare | undefined;
  /** Lines changed per language over the year, Other included. */
  readonly languages: readonly LanguageLineCount[];
  /** Per-repo rows in the year, as published: public, named and anonymous rows. A repo with no row isn't in it. */
  readonly repoRows: readonly DataFile["repoDays"][number][];
}

export function yearOf(file: DataFile): Year {
  const { from, to } = pastYear(file);
  const span = { from, to };
  const rows = rowsIn(file, span);
  const cache = new Map<string, unknown>();
  const once = <T>(key: string, make: () => T): T => {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key) as T;
  };
  return {
    file,
    from,
    to,
    rows,
    active: new Set(rows.filter(isActive).map((row) => row.date)),
    get style() {
      return once("style", () => commitStyle(file, span));
    },
    get patterns() {
      return once("patterns", () => timePatterns(file, span));
    },
    get sessions() {
      return once("sessions", () => sessions(file, span));
    },
    get streaks() {
      return once("streaks", () => streaks(file, span));
    },
    get flow() {
      return once("flow", () => prFlow(file, span));
    },
    get depth() {
      return once("depth", () => reviewDepth(file, span));
    },
    get releases() {
      return once("releases", () => releases(file, span));
    },
    get testShare() {
      return once("testShare", () => testShare(file, span));
    },
    get languages() {
      return once("languages", () => sumLanguageLines(rows.map((row) => row.languages)));
    },
    get repoRows() {
      return once("repoRows", () => file.repoDays.filter((row) => inSpan(row.date, span)));
    },
  };
}

export interface Definition {
  readonly id: string;
  readonly name: string;
  /**
   * How it's earned, in a short line that fits one line of a trophy tile in the widest face: about 34 characters,
   * Matrix's mono face at the narrow tile's text width (render-cards' tile test fails on a cut line).
   */
  readonly about: string;
  /** How it's earned in full, where there's room (a trophy's page, its alt text), when `about` had to shorten it. */
  readonly detail?: string;
  /** The unit of its levels when they're shares: "%". */
  readonly unit?: "%";
  /** What it reads when that isn't the card's year, such as "the twelve whole months before the current one". */
  readonly span?: string;
  /** The least it reads from, for a trophy that reads nothing from less, such as "10 commits or more". */
  readonly from?: string;
  /** Its levels as they're written, for a trophy whose levels depend on the year, such as Full Tally's top. */
  readonly levelsShown?: readonly (number | "all")[];
  readonly card: TrophyCard;
  readonly needs?: readonly TrophySetting[];
  /**
   * The five levels' thresholds, lowest first; left out for a trophy without levels, earned when `measure` is 1. A
   * fixed ladder (ladder()) carries its thresholds as `fixed`; one that reads the year gives levelsShown instead.
   */
  readonly levels?: ((year: Year) => readonly number[]) & { readonly fixed?: readonly number[] };
  /** The value, or undefined when there's too little to read it from. */
  readonly measure: (year: Year) => number | undefined;
}

/** Five fixed thresholds, readable without a year as `fixed`. */
export const ladder = (...thresholds: [number, number, number, number, number]) =>
  Object.assign(() => thresholds, { fixed: thresholds });

/** 1 when earned, 0 when not: a trophy without levels. */
export const earnedIf = (earned: boolean) => (earned ? 1 : 0);

export const sum = (values: readonly number[]) => values.reduce((total, n) => total + n, 0);

/** A share from 0 to 1 in percent, to one decimal. */
export const percent = (share: number) => Math.round(share * 1000) / 10;

/** The counts in the bins `pick` chooses. */
export const countIn = (bins: readonly CountBin[], pick: (bin: CountBin) => boolean) =>
  sum(bins.filter(pick).map((bin) => bin.count));

/** The bin holding the middle count, or undefined for none. */
export function medianOf<T extends { readonly count: number }>(bins: readonly T[]): T | undefined {
  const index = medianBin(bins.map((bin) => bin.count));
  return index === undefined ? undefined : bins[index];
}
