// Turns what a run collected into the data file, applying the private-detail rules. Which repos are shown, kept or
// held back is decided in exposure.ts; this table is what each level then publishes:
//
// | Figure                                    | counts (default)          | monthly            | daily              |
// |-------------------------------------------|---------------------------|--------------------|--------------------|
// | All-groups daily commits                  | every repo, held-back too | same               | same               |
// | All-groups daily PRs, reviews, issues     | shown + kept              | same               | same               |
// | Group daily commits, PRs, reviews, issues | shown + kept              | same               | same               |
// | Daily lines and languages                 | shown only                | shown only         | shown + kept       |
// | All-groups monthly lines and languages    | shown + kept              | same               | same               |
// | Group monthly lines and languages         | none                      | shown + kept       | shown + kept       |
// | Private-repo count (privateRepos)         | only with showCount: every private repo counted, held-back too  |
//
// An anonymous row's own private.anonymousRows setting narrows what its repo adds anywhere: at "counts" its lines appear
// nowhere (its own row shows 0 lines), at "lines" its lines count but its languages are listed as "Other", and at
// "everything" it is like any shown repo. A language that fewer than MIN_HIDDEN kept repos used in a period is listed
// as "Other" wherever kept repos' lines are included.
import type { PrivateDetailLevel, ResolvedConfig } from "../schema/config.ts";
import type { DataFile, GroupDayRow, GroupMonthRow, RepoDayRow } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { ACTIVITY_FIELDS, type Collected, type CollectedDay, emptyActivity, type LanguageLines } from "./collected.ts";
import { type Exposure, MIN_HIDDEN, planExposure } from "./exposure.ts";

export const OTHER_LANGUAGE = "Other";

const COUNT_FIELDS = ["prsOpened", "prsMerged", "reviews", "issuesOpened"] as const;

export function publish(collected: Collected, config: ResolvedConfig): DataFile {
  const exposure = planExposure(collected, {
    anonymousRows: config.private.anonymousRows,
    namedRepos: config.named.repos,
  });
  const groupsOf = new Map(collected.repos.map((r) => [r.id, new Set(r.groups)]));
  // A day for a repo the run doesn't know is a collector bug; publishing it would count it as hidden work by default.
  for (const d of collected.days) {
    if (!groupsOf.has(d.repo)) throw new Error(`Collected activity on ${d.date} names a repo that wasn't collected`);
  }
  const byDate = groupBy(collected.days, (d) => d.date);
  const byMonth = groupBy(collected.days, (d) => d.date.slice(0, 7));
  const allDetail = config.private.detail;

  const days: GroupDayRow[] = [];
  for (const [date, rows] of sortedEntries(byDate)) {
    pushIfActive(days, { date, group: null, ...dayFigures(rows, exposure, allDetail, true) });
    for (const group of config.groups) {
      const members = rows.filter((r) => groupsOf.get(r.repo)?.has(group.label));
      pushIfActive(days, { date, group: group.label, ...dayFigures(members, exposure, group.privateDetail, false) });
    }
  }

  const months: GroupMonthRow[] = [];
  for (const [month, rows] of sortedEntries(byMonth)) {
    pushIfActive(months, { month, group: null, ...linesOf(rows, exposure, true) });
    for (const group of config.groups) {
      if (group.privateDetail === "counts") continue;
      const members = rows.filter((r) => groupsOf.get(r.repo)?.has(group.label));
      pushIfActive(months, { month, group: group.label, ...linesOf(members, exposure, true) });
    }
  }

  const repoDays: RepoDayRow[] = [];
  for (const [date, rows] of sortedEntries(byDate)) {
    for (const row of rows) {
      const shown = exposure.shown.get(row.repo);
      if (shown === undefined) continue;
      const figures = emptyActivity();
      for (const field of ACTIVITY_FIELDS) figures[field] = row[field];
      if (exposure.anonymousShow.get(row.repo) === "counts") {
        figures.linesAdded = 0;
        figures.linesRemoved = 0;
      }
      pushIfActive(repoDays, { date, repo: shown.key, ...figures });
    }
  }
  repoDays.sort((a, b) => compare(a.date, b.date) || keyNumber(a.repo) - keyNumber(b.repo));

  const file: DataFile = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: collected.generatedAt,
    timezone: collected.timezone,
    settings: {
      privateDetail: allDetail,
      sources: config.sources.map((s) => s.label),
      groups: config.groups.map((g) => ({ label: g.label, privateDetail: g.privateDetail })),
      anonymousRows: config.private.anonymousRows.map((row) => ({ id: row.id, show: row.show })),
      namedRepos: [...config.named.repos],
      namedOwners: [...config.named.owners],
      showCount: config.private.showCount,
    },
    repos: [...exposure.shown.values()],
    days,
    repoDays,
    months,
  };
  if (config.private.showCount) {
    return { ...file, privateRepos: collected.repos.filter((r) => r.private).length };
  }
  return file;
}

/** One day's figures for a set of repo-days: the all-groups row (allGroups) or one group's row. */
function dayFigures(rows: readonly CollectedDay[], exposure: Exposure, detail: PrivateDetailLevel, allGroups: boolean) {
  const figures = emptyActivity();
  for (const row of rows) {
    const shown = exposure.shown.has(row.repo);
    const kept = exposure.kept.has(row.repo);
    // The one exception: all-groups daily commits include every private commit, held-back ones too.
    if (shown || kept || allGroups) figures.commits += row.commits;
    if (!(shown || kept)) continue;
    for (const field of COUNT_FIELDS) figures[field] += row[field];
  }
  const lines = linesOf(rows, exposure, detail === "daily");
  return { ...figures, linesAdded: lines.linesAdded, linesRemoved: lines.linesRemoved, languages: lines.languages };
}

/** Lines and languages from shown repos, plus kept repos when `includeKept`, folding rare kept languages into Other. */
function linesOf(rows: readonly CollectedDay[], exposure: Exposure, includeKept: boolean) {
  let linesAdded = 0;
  let linesRemoved = 0;
  const totals = new Map<string, { added: number; removed: number }>();
  const keptUsers = new Map<string, Set<string>>();
  const keptLines: { repo: string; language: LanguageLines }[] = [];
  const add = (name: string, added: number, removed: number) => {
    const t = totals.get(name) ?? { added: 0, removed: 0 };
    totals.set(name, { added: t.added + added, removed: t.removed + removed });
  };

  for (const row of rows) {
    const shown = exposure.shown.has(row.repo);
    const kept = includeKept && exposure.kept.has(row.repo);
    const show = exposure.anonymousShow.get(row.repo) ?? "everything";
    if ((!shown && !kept) || (shown && show === "counts")) continue;
    linesAdded += row.linesAdded;
    linesRemoved += row.linesRemoved;
    for (const language of row.languages) {
      if (shown) {
        add(show === "everything" ? language.name : OTHER_LANGUAGE, language.added, language.removed);
      } else {
        keptLines.push({ repo: row.repo, language });
        if (language.added + language.removed > 0) {
          keptUsers.set(language.name, (keptUsers.get(language.name) ?? new Set()).add(row.repo));
        }
      }
    }
  }
  for (const { language } of keptLines) {
    const common = (keptUsers.get(language.name)?.size ?? 0) >= MIN_HIDDEN;
    add(common ? language.name : OTHER_LANGUAGE, language.added, language.removed);
  }
  const languages = [...totals.entries()]
    .filter(([, t]) => t.added + t.removed > 0)
    .map(([name, t]) => ({ name, added: t.added, removed: t.removed }))
    .sort((a, b) => b.added + b.removed - (a.added + a.removed) || compare(a.name, b.name));
  return { linesAdded, linesRemoved, languages };
}

function pushIfActive<T extends object>(list: T[], row: T): void {
  const values: unknown[] = Object.values(row);
  const active = values.some((v) => (typeof v === "number" ? v > 0 : Array.isArray(v) && v.length > 0));
  if (active) list.push(row);
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list === undefined) map.set(k, [item]);
    else list.push(item);
  }
  return map;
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
