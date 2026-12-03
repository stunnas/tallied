// Turns what a run collected into the data file, under the rule in exposure.ts: the all-groups and per-group daily rows
// hold every repo's commits, PRs, reviews, issues, lines and languages, and only the repos exposure.ts shows get rows of
// their own. A language not on GitHub Linguist's list is published as Other, and the private-repo count appears only
// with private.showCount.
//
// An anonymous row's show level limits only that row's own figures: at "counts" its repoDays rows have no lines fields
// (imported lines included) and no languages, and at "lines" no languages. Public and named repos' rows show all three.
// Imported lines (commits over the import threshold) are counted apart from linesAdded and linesRemoved and in no
// language.

import { publishedLanguage } from "../languages/languages.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile, GroupDayRow, RepoDayRow } from "../schema/data-file.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import { ACTIVITY_FIELDS, type Collected, type CollectedDay, emptyActivity, LINE_FIELDS } from "./collected.ts";
import { planExposure } from "./exposure.ts";
import { groupBy } from "./group-by.ts";

type LineField = (typeof LINE_FIELDS)[number];

/** The figures a counts-only row keeps: every activity field but the lines fields. */
const COUNT_FIELDS = ACTIVITY_FIELDS.filter(
  (f): f is Exclude<(typeof ACTIVITY_FIELDS)[number], LineField> => !(LINE_FIELDS as readonly string[]).includes(f),
);

export function publish(collected: Collected, config: ResolvedConfig): DataFile {
  const exposure = planExposure(collected, {
    anonymousRows: config.private.anonymousRows,
    namedRepos: config.named.repos,
  });
  const groupsOf = new Map(collected.repos.map((r) => [r.id, new Set(r.groups)]));
  // A day for a repo the run doesn't know is a collector bug, not activity to count.
  for (const d of collected.days) {
    if (!groupsOf.has(d.repo)) throw new Error(`Collected activity on ${d.date} names a repo that wasn't collected`);
  }
  const byDate = sortedEntries(groupBy(collected.days, (d) => d.date));

  const days: GroupDayRow[] = [];
  for (const [date, rows] of byDate) {
    pushIfActive(days, { date, group: null, ...totals(rows) });
    for (const group of config.groups) {
      const members = rows.filter((r) => groupsOf.get(r.repo)?.has(group.label));
      pushIfActive(days, { date, group: group.label, ...totals(members) });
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
      // Undefined for a public or named repo, which shows everything.
      const show = exposure.anonymousShow.get(row.repo) ?? "everything";
      pushIfActive(repoDays, {
        date,
        repo: shown.key,
        ...counts,
        ...(show === "counts" ? {} : lines),
        ...(show === "everything" ? { languages: publishedLanguages([row]) } : {}),
      });
    }
  }
  repoDays.sort((a, b) => compare(a.date, b.date) || keyNumber(a.repo) - keyNumber(b.repo));

  const file: DataFile = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: collected.generatedAt,
    timezone: collected.timezone,
    settings: {
      sources: config.sources.map((s) => ({ label: s.label, kind: s.kind, secret: s.secret })),
      groups: config.groups.map((g) => ({ label: g.label })),
      anonymousRows: config.private.anonymousRows.map((row) => ({ id: row.id, number: row.number, show: row.show })),
      namedRepos: [...config.named.repos],
      namedOwners: [...config.named.owners],
      showCount: config.private.showCount,
    },
    repos: [...exposure.shown.values()],
    days,
    repoDays,
  };
  if (config.private.showCount) {
    return { ...file, privateRepos: collected.repos.filter((r) => r.private).length };
  }
  return file;
}

/** Every figure for a set of repo-days, in full, with languages named only from Linguist's list. */
function totals(rows: readonly CollectedDay[]) {
  const figures = emptyActivity();
  for (const row of rows) {
    for (const field of ACTIVITY_FIELDS) figures[field] += row[field];
  }
  return { ...figures, languages: publishedLanguages(rows) };
}

/** The lines by language of a set of repo-days, each named from Linguist's list or as Other, largest first. */
function publishedLanguages(rows: readonly CollectedDay[]) {
  const languages = new Map<string, { added: number; removed: number }>();
  for (const row of rows) {
    for (const language of row.languages) {
      const name = publishedLanguage(language.name);
      const t = languages.get(name) ?? { added: 0, removed: 0 };
      languages.set(name, { added: t.added + language.added, removed: t.removed + language.removed });
    }
  }
  return [...languages.entries()]
    .filter(([, t]) => t.added + t.removed > 0)
    .map(([name, t]) => ({ name, added: t.added, removed: t.removed }))
    .sort((a, b) => b.added + b.removed - (a.added + a.removed) || compare(a.name, b.name));
}

function pushIfActive<T extends object>(list: T[], row: T): void {
  const values: unknown[] = Object.values(row);
  const active = values.some((v) => (typeof v === "number" ? v > 0 : Array.isArray(v) && v.length > 0));
  if (active) list.push(row);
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
