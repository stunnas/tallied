// Turns what a run collected into the data file, under the rule in exposure.ts: the all-groups and per-group daily rows
// hold every repo's commits, PRs, reviews, issues, lines and languages, and only the repos exposure.ts shows get rows of
// their own. A language not on GitHub Linguist's list is published as Other, and the private-repo count appears only
// with private.showCount.
//
// An anonymous row's show level limits only that row's own figures: at "counts" its repoDays rows have no lines fields
// (imported lines included), no commit or PR sizes and no languages, and at "lines" no languages. Public and named
// repos' rows show all of them. Imported lines (commits over the import threshold) are counted apart from linesAdded and
// linesRemoved and in no language. Every row has commits by hour, type and subject length, and sessions with their
// lengths, worked out from the commit times of all the repos the row covers (commits/commit-style.ts has the rules); the
// times and subjects themselves are never published. PR flow and review figures (prs/pr-flow.ts) are summed per row like the activity counts, each left out of
// a row that has none; first-review times, a collaborator's timing, appear only with `firstReviewTimes` and then only
// in group rows and public repos' own rows. Releases go in every row; lines in test files, like other lines, need show
// level "lines". Public and named repos' entries carry their stars, forks and creation day, a public repo's its node ID
// too (which the next run matches by: visibility.ts), and the file the user's followers: snapshots from when it was made, not daily figures. `timezoneSet` says whether tallied.yml set the time
// zone the file counts in, rather than leaving it at UTC. Contributions elsewhere (the user's daily contributions in
// private repos no source reads) are published only once approved (contributionsElsewhere), by UTC day, counts only.
// Repos whose visibility changed since the last publish are listed as visibility.ts says. A group whose only active repo
// is private and waits for approval (private-groups.ts) is listed in the settings but gets no daily rows, and is named
// in heldGroups, for a dashboard to say it waits.

import { type DaySessions, emptySessionLengths, sessionsByDate } from "../commits/commit-style.ts";
import { dayFormatter } from "../dates/day.ts";
import { sumLanguageLines } from "../languages/language-lines.ts";
import { publishedLanguage } from "../languages/languages.ts";
import { addPrFlow, firstReviewsPublished, type PrFlow } from "../prs/pr-flow.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile, DataFileRepo, GroupDayRow, RepoDayRow } from "../schema/data-file.ts";
import { SHOW_LEVEL_FIELDS } from "../schema/fields.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import {
  ACTIVITY_FIELDS,
  addCommitStyle,
  type Collected,
  type CollectedDay,
  type CollectedRepo,
  type ElsewhereDay,
  EXTRA_COUNTS,
  emptyActivity,
  emptyCommitStyle,
  hasActivity,
  LINE_FIELDS,
} from "./collected.ts";
import { type Exposure, planExposure } from "./exposure.ts";
import { groupBy } from "./group-by.ts";
import type { PrivateGroup } from "./private-groups.ts";
import { addCounts } from "./sparse.ts";
import { type LastPublish, visibilityChanges } from "./visibility.ts";

type LineField = (typeof LINE_FIELDS)[number];

/** The figures a counts-only row keeps: every activity field but the lines fields. */
const COUNT_FIELDS = ACTIVITY_FIELDS.filter(
  (f): f is Exclude<(typeof ACTIVITY_FIELDS)[number], LineField> => !(LINE_FIELDS as readonly string[]).includes(f),
);

/** Which repos `config` gives their own rows, and their keys: what publish writes, for code that needs the keys too. */
export function exposureOf(collected: Collected, config: ResolvedConfig): Exposure {
  return planExposure(collected, {
    anonymousRows: config.private.anonymousRows,
    namedRepos: config.named.repos,
  });
}

/** What the widening gate decided for the groups whose only active repo is private (private-groups.ts). */
export interface PublishedGroups {
  /** The ones published, as the settings record them. */
  readonly published: readonly PrivateGroup[];
  /** The labels of the ones that wait, which get no daily rows. */
  readonly held: ReadonlySet<string>;
}

/**
 * The data file for what `collected` holds under `config`; `last`, the file last deployed, says what changed
 * visibility, and `groups` which groups whose only active repo is private publish (none, and none held, without it).
 */
export function publish(
  collected: Collected,
  config: ResolvedConfig,
  last?: LastPublish,
  groups: PublishedGroups = { published: [], held: new Set() },
): DataFile {
  const exposure = exposureOf(collected, config);
  const visibility = visibilityChanges(collected, exposure, last);
  const heldGroups = config.groups.map((g) => g.label).filter((label) => groups.held.has(label));
  const groupsOf = new Map(collected.repos.map((r) => [r.id, new Set(r.groups)]));
  const reposById = new Map(collected.repos.map((r) => [r.id, r]));
  const dayOf = dayFormatter(collected.timezone);
  // A day for a repo the run doesn't know is a collector bug, not activity to count.
  for (const d of collected.days) {
    if (!groupsOf.has(d.repo)) throw new Error(`Collected activity on ${d.date} names a repo that wasn't collected`);
  }
  const byDate = sortedEntries(groupBy(collected.days, (d) => d.date));
  const inGroup = (label: string) => (r: CollectedDay) => groupsOf.get(r.repo)?.has(label) === true;
  // Sessions run across days and repos, so each row's are worked out from all the days it covers.
  const allSessions = sessionsOf(collected.days);
  const groupSessions = new Map(
    config.groups.map((g) => [g.label, sessionsOf(collected.days.filter(inGroup(g.label)))]),
  );
  const repoSessions = new Map(
    [...groupBy(collected.days, (d) => d.repo).entries()].map(([repo, rows]) => [repo, sessionsOf(rows)]),
  );

  const days: GroupDayRow[] = [];
  for (const [date, rows] of byDate) {
    pushIfActive(days, {
      date,
      group: null,
      ...totals(rows, config.firstReviewTimes),
      ...sessionsOn(allSessions, date),
    });
    for (const group of config.groups) {
      if (groups.held.has(group.label)) continue;
      const members = rows.filter(inGroup(group.label));
      pushIfActive(days, {
        date,
        group: group.label,
        ...totals(members, config.firstReviewTimes),
        ...sessionsOn(groupSessions.get(group.label), date),
      });
    }
  }

  const repoDays: RepoDayRow[] = [];
  for (const [date, rows] of byDate) {
    for (const row of rows) {
      const shown = exposure.shown.get(row.repo);
      if (shown === undefined) continue;
      // Object.fromEntries can't type its keys; COUNT_FIELDS fixes them, so the cast is safe.
      const counts = Object.fromEntries(COUNT_FIELDS.map((field) => [field, row[field]])) as Record<
        (typeof COUNT_FIELDS)[number],
        number
      >;
      const lines = Object.fromEntries(LINE_FIELDS.map((field) => [field, row[field]])) as Record<LineField, number>;
      // A public or named repo has no show level of its own and shows everything.
      const shows = SHOW_LEVEL_FIELDS[exposure.anonymousShow.get(row.repo) ?? "everything"];
      pushIfActive(repoDays, {
        date,
        repo: shown.key,
        ...counts,
        ...(shows.lines ? lines : {}),
        commitHours: { ...row.commitHours },
        commitTypes: { ...row.commitTypes },
        subjectLengths: [...row.subjectLengths],
        ...sessionsOn(repoSessions.get(row.repo), date),
        ...(shows.lines ? { commitSizes: [...row.commitSizes] } : {}),
        ...prFlowOf([row], {
          sizes: shows.lines,
          firstReviews: firstReviewsPublished(config.firstReviewTimes, shown.kind),
        }),
        ...releasesAndTestLinesOf([row], { testLines: shows.lines }),
        ...(shows.languages ? { languages: publishedLanguages([row]) } : {}),
      });
    }
  }
  repoDays.sort((a, b) => compare(a.date, b.date) || keyNumber(a.repo) - keyNumber(b.repo));

  const file: DataFile = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: collected.generatedAt,
    timezone: collected.timezone,
    timezoneSet: config.timezone !== undefined,
    settings: {
      sources: config.sources.map((s) => ({ label: s.label, kind: s.kind, secret: s.secret })),
      groups: config.groups.map((g) => ({ label: g.label })),
      privateGroups: groups.published.map((g) => ({ label: g.label, fingerprint: g.fingerprint })),
      anonymousRows: config.private.anonymousRows.map((row) => ({ id: row.id, number: row.number, show: row.show })),
      retiredNumbers: [...config.private.retiredNumbers],
      namedRepos: [...config.named.repos],
      namedOwners: [...config.named.owners],
      showCount: config.private.showCount,
      firstReviewTimes: config.firstReviewTimes,
      splitCard: config.splitCard,
      contributionsElsewhere: config.contributionsElsewhere,
    },
    repos: [...exposure.shown.entries()].map(([id, shown]) => withReach(shown, reposById.get(id), dayOf)),
    days,
    repoDays,
    ...(collected.followers === undefined ? {} : { followers: collected.followers }),
    ...(visibility === undefined ? {} : { visibility }),
    ...(heldGroups.length === 0 ? {} : { heldGroups }),
    ...(config.contributionsElsewhere && collected.elsewhere !== undefined
      ? { elsewhere: elsewhereDays(collected.elsewhere) }
      : {}),
  };
  if (config.private.showCount) {
    return { ...file, privateRepos: collected.repos.filter((r) => r.private).length };
  }
  return file;
}

/** Every figure for a set of repo-days, in full, with languages named only from Linguist's list. */
function totals(rows: readonly CollectedDay[], firstReviewTimes: boolean) {
  const figures = emptyActivity();
  const style = emptyCommitStyle();
  for (const row of rows) {
    for (const field of ACTIVITY_FIELDS) figures[field] += row[field];
    addCommitStyle(style, row);
  }
  return {
    ...figures,
    ...style,
    ...prFlowOf(rows, { sizes: true, firstReviews: firstReviewsPublished(firstReviewTimes, undefined) }),
    ...releasesAndTestLinesOf(rows, { testLines: true }),
    languages: publishedLanguages(rows),
  };
}

/** Releases and, when asked for, test lines of a set of repo-days, each left out when zero. */
function releasesAndTestLinesOf(
  rows: readonly CollectedDay[],
  include: { testLines: boolean },
): { releases?: number; testLines?: number } {
  let counts: Partial<Record<(typeof EXTRA_COUNTS)[number], number>> = {};
  for (const row of rows) counts = addCounts(counts, row, EXTRA_COUNTS);
  const { testLines, ...rest } = counts;
  return { ...rest, ...(include.testLines && testLines !== undefined ? { testLines } : {}) };
}

/** The PR and review figures of a set of repo-days, with PR sizes and first-review times only when asked for. */
function prFlowOf(
  rows: readonly CollectedDay[],
  include: { sizes: boolean; firstReviews: boolean },
): Omit<PrFlow, "prSizes"> & { prSizes?: number[] } {
  let flow: PrFlow = {};
  for (const row of rows) flow = addPrFlow(flow, row);
  const { prSizes, prFirstReviewHours, ...rest } = flow;
  return {
    ...rest,
    ...(include.sizes && prSizes !== undefined ? { prSizes: [...prSizes] } : {}),
    ...(include.firstReviews && prFirstReviewHours !== undefined ? { prFirstReviewHours } : {}),
  };
}

type Sessions = Map<string, DaySessions>;

function sessionsOf(rows: readonly CollectedDay[]): Sessions {
  return sessionsByDate(rows.flatMap((row) => row.commitTimes.map((at) => ({ date: row.date, at }))));
}

function sessionsOn(sessions: Sessions | undefined, date: string) {
  const day = sessions?.get(date);
  return {
    sessions: day?.sessions ?? 0,
    sessionMinutes: day?.minutes ?? 0,
    sessionLengths: [...(day?.lengths ?? emptySessionLengths())],
  };
}

/** The lines by language of a set of repo-days, each named from Linguist's list or as Other, largest first. */
function publishedLanguages(rows: readonly CollectedDay[]) {
  return sumLanguageLines(
    rows.map((row) => row.languages),
    publishedLanguage,
  );
}

/** Adds a row that has any activity: a figure above zero anywhere in it (commit sizes are always there, as zeros). */
function pushIfActive<T extends object>(list: T[], row: T): void {
  if (Object.values(row).some(hasActivity)) list.push(row);
}

function sortedEntries<T>(map: Map<string, T>): [string, T][] {
  return [...map.entries()].sort(([a], [b]) => compare(a, b));
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function keyNumber(key: string): number {
  return Number(key.slice(1));
}

/**
 * A shown repo's row, with its stars, forks and creation day when it's public or named, and its node ID when it's
 * public. An anonymous row gets none of them: a private project's age or popularity could point at it.
 */
function withReach(
  shown: DataFileRepo,
  repo: CollectedRepo | undefined,
  dayOf: (isoDate: string) => string | undefined,
): DataFileRepo {
  if (shown.kind === "anonymous" || repo === undefined) return shown;
  const created = repo.createdAt === undefined ? undefined : dayOf(repo.createdAt);
  return {
    ...shown,
    // A public repo's node ID isn't secret; the next run matches by it, not by a name the deployed file could make up.
    ...(shown.kind === "public" ? { id: repo.id } : {}),
    ...(repo.stars === undefined ? {} : { stars: repo.stars }),
    ...(repo.forks === undefined ? {} : { forks: repo.forks }),
    ...(created === undefined ? {} : { created }),
  };
}

/** Contributions elsewhere as the data file holds them: days with any, one entry a day, oldest first. */
function elsewhereDays(days: readonly ElsewhereDay[]): { date: string; contributions: number }[] {
  const byDate = new Map<string, number>();
  for (const day of days) byDate.set(day.date, (byDate.get(day.date) ?? 0) + day.contributions);
  return sortedEntries(byDate)
    .filter(([, contributions]) => contributions > 0)
    .map(([date, contributions]) => ({ date, contributions }));
}
