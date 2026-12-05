// What the Split card shows, worked out from the data file over the past year (the 365 days ending on the day the file
// was made, as every card counts it): where the user's work went, public against private. For every user, with no setting,
// once the Tallied repo's owner approves its first publish (publish/widening.ts).
//
// The data file keeps no split of its own: every repo it lists as public has rows of its own, so the public side adds
// those up, and the private side is the all-groups totals less the public side. Private repos count as private, named
// or not, with an anonymous row or none, and so do the public repos collected as private, whose names would show
// their owner (source-github's collect.ts header has the rule). That is exact for everything a row adds
// up, but not for sessions, which run across repos, so the card leaves sessions out. The private side never names a
// repo: only its totals, its hours and its top language are shown.
//
// - commits: non-merge commits, as every card counts them (metrics/time-and-style.ts's commitStyle): each row's
//   subject-length bins added up.
// - lines: lines changed, added plus removed, imported lines apart and not counted.
// - prsMerged, reviews: as the rows count them.
// - topLanguage: the language with the most lines changed on that side (language-lines.ts's order), Other never
//   named; undefined with none.
// - byHour: commits by hour of day, 24 entries from midnight in the file's time zone, merges included, as the Rhythm
//   card counts them; busiestHours: the hours with the most, every one of a tie, none with no commits.
// - timezone: the IANA zone hours count in, or undefined while tallied.yml sets none (UTC).
// - repos: the public repos the file names, and the private ones counted only when private.showCount publishes it.

import { byLinesChanged, type LanguageLineCount, sumLanguageLines } from "../languages/language-lines.ts";
import { OTHER_LANGUAGE } from "../languages/languages.ts";
import { inSpan, type Row, rowsIn } from "../metrics/scope.ts";
import type { DataFile } from "../schema/data-file.ts";
import { busiestOf, cardRepos, pastYear } from "./year.ts";

export interface SplitSide {
  readonly commits: number;
  readonly lines: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly topLanguage: string | undefined;
  readonly byHour: readonly number[];
  readonly busiestHours: readonly number[];
}

export interface SplitFigures {
  readonly public: SplitSide;
  readonly private: SplitSide;
  readonly timezone: string | undefined;
  readonly repos: { readonly public: number; readonly private?: number };
}

interface Sums {
  readonly commits: number;
  readonly lines: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly languages: readonly LanguageLineCount[];
  readonly byHour: readonly number[];
}

function sums(rows: readonly Row[]): Sums {
  const byHour = Array<number>(24).fill(0);
  let commits = 0;
  let lines = 0;
  let prsMerged = 0;
  let reviews = 0;
  for (const row of rows) {
    commits += row.subjectLengths.reduce((sum, n) => sum + n, 0);
    lines += (row.linesAdded ?? 0) + (row.linesRemoved ?? 0);
    prsMerged += row.prsMerged;
    reviews += row.reviews;
    for (const [hour, n] of Object.entries(row.commitHours)) {
      const h = Number(hour);
      byHour[h] = (byHour[h] ?? 0) + (n ?? 0);
    }
  }
  return { commits, lines, prsMerged, reviews, languages: sumLanguageLines(rows.map((row) => row.languages)), byHour };
}

/** All groups' sums less the public side's, never below zero. */
function less(all: Sums, part: Sums): Sums {
  const rest = (a: number, b: number) => Math.max(0, a - b);
  const partOf = new Map(part.languages.map((l) => [l.name, l]));
  return {
    commits: rest(all.commits, part.commits),
    lines: rest(all.lines, part.lines),
    prsMerged: rest(all.prsMerged, part.prsMerged),
    reviews: rest(all.reviews, part.reviews),
    languages: all.languages.map((l) => ({
      name: l.name,
      added: rest(l.added, partOf.get(l.name)?.added ?? 0),
      removed: rest(l.removed, partOf.get(l.name)?.removed ?? 0),
    })),
    byHour: all.byHour.map((n, hour) => rest(n, part.byHour[hour] ?? 0)),
  };
}

function side(s: Sums): SplitSide {
  const top = [...s.languages]
    .filter((l) => l.name !== OTHER_LANGUAGE && l.added + l.removed > 0)
    .sort(byLinesChanged)[0];
  return {
    commits: s.commits,
    lines: s.lines,
    prsMerged: s.prsMerged,
    reviews: s.reviews,
    topLanguage: top?.name,
    byHour: s.byHour,
    busiestHours: busiestOf(s.byHour),
  };
}

export function splitFigures(file: DataFile): SplitFigures {
  const year = pastYear(file);
  const publicKeys = new Set(file.repos.filter((repo) => repo.kind === "public").map((repo) => repo.key));
  const all = sums(rowsIn(file, year));
  const publicSums = sums(file.repoDays.filter((row) => publicKeys.has(row.repo) && inSpan(row.date, year)));
  return {
    public: side(publicSums),
    private: side(less(all, publicSums)),
    timezone: file.timezoneSet ? file.timezone : undefined,
    repos: cardRepos(file),
  };
}
