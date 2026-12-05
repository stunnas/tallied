// What the Split card shows, worked out from the data file over the past year (the 365 days ending on the day the file
// was made, as every card counts it): where the user's work went, public against private. Always on, for every user.
//
// The data file keeps no split of its own: every public repo has rows of its own, so the public side adds those up, and
// the private side is the all-groups totals less the public side (named private repos, anonymous rows and repos with no
// row all count as private). That is exact for everything a row adds up, but not for sessions, which run across repos,
// so the card leaves sessions out. A private side never names a repo: only its totals, its busiest hours and its top
// language are shown.
//
// - commits: non-merge commits, as every card counts them (metrics/time-and-style.ts's commitStyle): each row's
//   subject-length bins added up.
// - lines: lines changed, added plus removed, imported lines apart and not counted.
// - prsMerged, reviews: as the rows count them.
// - topLanguage: the language with the most lines changed on that side, Other never named; undefined with none.
// - byHour: commits by hour of day, 24 entries from midnight in the file's time zone, merges included, as the Rhythm
//   card counts them.
// - timezone: the IANA zone hours count in, or undefined while tallied.yml sets none (UTC).
// - repos: the public repos the file names, and the private ones counted only when private.showCount publishes it.

import { OTHER_LANGUAGE } from "../languages/languages.ts";
import { rowsIn } from "../metrics/scope.ts";
import type { DataFile } from "../schema/data-file.ts";
import { cardRepos, pastYear } from "./year.ts";

export interface SplitSide {
  readonly commits: number;
  readonly lines: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly topLanguage: string | undefined;
  readonly byHour: readonly number[];
}

export interface SplitFigures {
  readonly public: SplitSide;
  readonly private: SplitSide;
  readonly timezone: string | undefined;
  readonly repos: { readonly public: number; readonly private?: number };
}

type Row = ReturnType<typeof rowsIn>[number];

interface Sums {
  commits: number;
  lines: number;
  prsMerged: number;
  reviews: number;
  languages: Map<string, number>;
  byHour: number[];
}

function sums(rows: readonly Row[]): Sums {
  const total: Sums = {
    commits: 0,
    lines: 0,
    prsMerged: 0,
    reviews: 0,
    languages: new Map(),
    byHour: Array(24).fill(0),
  };
  for (const row of rows) {
    total.commits += row.subjectLengths.reduce((sum, n) => sum + n, 0);
    total.lines += (row.linesAdded ?? 0) + (row.linesRemoved ?? 0);
    total.prsMerged += row.prsMerged;
    total.reviews += row.reviews;
    for (const language of row.languages ?? []) {
      const lines = language.added + language.removed;
      total.languages.set(language.name, (total.languages.get(language.name) ?? 0) + lines);
    }
    for (const [hour, n] of Object.entries(row.commitHours)) {
      const h = Number(hour);
      total.byHour[h] = (total.byHour[h] ?? 0) + (n ?? 0);
    }
  }
  return total;
}

/** The language with the most lines, ties by name, never Other; undefined with none. */
function top(languages: ReadonlyMap<string, number>): string | undefined {
  let best: [string, number] | undefined;
  for (const [name, lines] of languages) {
    if (name === OTHER_LANGUAGE || lines <= 0) continue;
    if (best === undefined || lines > best[1] || (lines === best[1] && name < best[0])) best = [name, lines];
  }
  return best?.[0];
}

function side(s: Sums): SplitSide {
  return {
    commits: s.commits,
    lines: s.lines,
    prsMerged: s.prsMerged,
    reviews: s.reviews,
    topLanguage: top(s.languages),
    byHour: s.byHour,
  };
}

/** The all-groups sums less the public ones, never below zero. */
function less(all: Sums, part: Sums): Sums {
  const rest = (a: number, b: number) => Math.max(0, a - b);
  return {
    commits: rest(all.commits, part.commits),
    lines: rest(all.lines, part.lines),
    prsMerged: rest(all.prsMerged, part.prsMerged),
    reviews: rest(all.reviews, part.reviews),
    languages: new Map([...all.languages].map(([name, n]) => [name, rest(n, part.languages.get(name) ?? 0)])),
    byHour: all.byHour.map((n, hour) => rest(n, part.byHour[hour] ?? 0)),
  };
}

export function splitFigures(file: DataFile): SplitFigures {
  const year = pastYear(file);
  const publicKeys = new Set(file.repos.filter((repo) => repo.kind === "public").map((repo) => repo.key));
  const all = sums(rowsIn(file, year));
  const open = sums(
    file.repoDays.filter((row) => publicKeys.has(row.repo) && row.date >= year.from && row.date <= year.to),
  );
  return {
    public: side(open),
    private: side(less(all, open)),
    timezone: file.timezoneSet ? file.timezone : undefined,
    repos: cardRepos(file),
  };
}
