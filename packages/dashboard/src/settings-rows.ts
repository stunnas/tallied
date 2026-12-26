// Privacy's anonymous rows, worked out apart from the page so they can be tested: each row with what the site last
// published for it, the rows the draft removed (shown struck through until Save, with Restore), the number a new row
// gets, the checks on an ID typed to add, and the edits each control makes to tallied.yml.
//
// A number is never used twice (core's publish/numbers.ts): a published row that's removed has its number retired in
// private.retiredNumbers, the same edit, and a new row takes the number after every one in use, retired or published.
// A row the site never published is removed without retiring its number, as no file showed it. Settings never reads a
// private repo, so it can check an ID's form and that it isn't already a row or a named repo, not that the repo exists
// or is private: the run does that.
import {
  ANONYMOUS_SHOW_LEVELS,
  type AnonymousShowLevel,
  anonymousLabel,
  anonymousLabelNumber,
  type DataFile,
  MAX_ANONYMOUS_NUMBER,
  REPO_NODE_ID,
} from "@tallied/core";
import type { ConfigEdit } from "@tallied/core/edit-config";
import type { Shown, ShownRow } from "./settings-draft.ts";
import { plural } from "./settings-labels.ts";

/** A row as Privacy lists it. */
export interface RowView extends ShownRow {
  /** Its place in tallied.yml's list, or undefined for one the draft removed. */
  readonly index: number | undefined;
  /** Whether the file as opened had it and the draft keeps it, the draft added it, or the draft removed it. */
  readonly state: "kept" | "added" | "removed";
  /** What the site last published for this row, in words; undefined when it published none. */
  readonly figures: string | undefined;
}

export interface Rows {
  /** The draft's rows and the ones it removed, by number, as each stays on its number. */
  readonly rows: readonly RowView[];
  readonly retired: readonly number[];
  /** The number a new row gets; undefined when every number is taken or retired. */
  readonly next: number | undefined;
}

/** A published row's figures when the file has no days for it. */
export const NOTHING_YET = "Nothing published yet";

/**
 * What tallied.json published for each repo it lists, by its key in the file: its commits, and its lines where the file
 * has them, else its PRs. A repo with no days published says so.
 */
export function dayFigures(file: DataFile): ReadonlyMap<string, string> {
  const totals = new Map<string, { commits: number; prs: number; lines: number | undefined }>();
  for (const day of file.repoDays) {
    const sum = totals.get(day.repo) ?? { commits: 0, prs: 0, lines: undefined };
    sum.commits += day.commits;
    sum.prs += day.prsOpened;
    if (day.linesAdded !== undefined || day.linesRemoved !== undefined)
      sum.lines = (sum.lines ?? 0) + (day.linesAdded ?? 0) + (day.linesRemoved ?? 0);
    totals.set(day.repo, sum);
  }
  return new Map(
    file.repos.map((repo) => {
      const sum = totals.get(repo.key);
      const words =
        sum === undefined
          ? NOTHING_YET
          : `${plural(sum.commits, "commit")} · ${sum.lines === undefined ? plural(sum.prs, "PR") : plural(sum.lines, "line changed", "lines changed")}`;
      return [repo.key, words];
    }),
  );
}

/**
 * What tallied.json published for each anonymous row, by its number: its commits, and its lines where its level
 * publishes them, else its PRs. A row with no days published says so.
 */
export function figuresOf(
  file: DataFile,
  /** dayFigures(file), which a page works out once per file and shares. */
  byKey: ReadonlyMap<string, string> = dayFigures(file),
): ReadonlyMap<number, string> {
  // Each anonymous repo's key, by the number in its label, which core's own reader of the label gives.
  const keyOf = new Map(
    file.repos.flatMap((repo) => {
      const number = repo.kind === "anonymous" ? anonymousLabelNumber(repo.name) : undefined;
      return number === undefined ? [] : [[number, repo.key] as const];
    }),
  );
  return new Map(
    file.settings.anonymousRows.map((row) => {
      const key = keyOf.get(row.number);
      return [row.number, (key === undefined ? undefined : byKey.get(key)) ?? NOTHING_YET];
    }),
  );
}

/**
 * The rows Privacy lists, by number: the draft's (or, signed out, the published ones), and those the draft removed from
 * the file as opened. A row's figures are the site's for it only while it's the same repo on the same number.
 */
export function rowsOf(
  shown: Shown,
  opened: Shown | undefined,
  file: DataFile,
  /** figuresOf(file), which a page works out once per file rather than on every edit. */
  figures: ReadonlyMap<number, string> = figuresOf(file),
): Rows {
  const publishedAt = new Map(file.settings.anonymousRows.map((row) => [row.number, row.id]));
  const figuresFor = (row: ShownRow) =>
    row.id === undefined || publishedAt.get(row.number) === row.id ? figures.get(row.number) : undefined;
  const kept = new Set(shown.anonymousRows.map((row) => row.id));
  const had = new Set(opened?.anonymousRows.map((row) => row.id));
  const removed = (opened?.anonymousRows ?? []).filter((row) => !kept.has(row.id));
  const rows: RowView[] = [
    ...shown.anonymousRows.map((row, index) => ({
      ...row,
      index,
      state: opened === undefined || had.has(row.id) ? ("kept" as const) : ("added" as const),
      figures: figuresFor(row),
    })),
    ...removed.map((row) => ({ ...row, index: undefined, state: "removed" as const, figures: figuresFor(row) })),
  ].sort((a, b) => a.number - b.number);
  const used = [
    ...rows.map((row) => row.number),
    ...shown.retiredNumbers,
    ...(opened?.retiredNumbers ?? []),
    ...file.settings.anonymousRows.map((row) => row.number),
    ...file.settings.retiredNumbers,
  ];
  const next = Math.max(0, ...used) + 1;
  return { rows, retired: shown.retiredNumbers, next: next > MAX_ANONYMOUS_NUMBER ? undefined : next };
}

/** Why `typed` can't be added as a row, or undefined when it can. */
export function idProblem(typed: string, rows: Rows, namedRepos: readonly string[]): string | undefined {
  const id = typed.trim();
  if (id === "") return "Type a repo's ID first.";
  if (!REPO_NODE_ID.test(id))
    return "That isn't a repo's ID. It starts R_, as in the command's list; a name or a link doesn't work here.";
  const row = rows.rows.find((each) => each.id === id);
  if (row !== undefined)
    return row.index === undefined
      ? `That repo is ${anonymousLabel(row.number)}, removed in this draft. Restore it instead.`
      : `That repo is already ${anonymousLabel(row.number)}.`;
  if (namedRepos.includes(id))
    return "That repo is shown by name, in named repos. A repo is either named or anonymous.";
  if (rows.next === undefined) return `Every number up to ${MAX_ANONYMOUS_NUMBER} is taken or retired.`;
  return undefined;
}

/** The edit adding `typed` as a new row at the next number, on the rows' level; check it with idProblem first. */
export function addEdits(typed: string, rows: Rows, count: number): ConfigEdit[] {
  if (rows.next === undefined) return [];
  return [{ path: ["private", "anonymousRows", count], value: { id: typed.trim(), number: rows.next } }];
}

/** The edit setting a row's own level, or with "default", taking it off so the row follows the rows' level. */
export function levelEdits(index: number, level: AnonymousShowLevel | "default"): ConfigEdit[] {
  const path = ["private", "anonymousRows", index, "show"];
  return [level === "default" ? { path } : { path, value: level }];
}

/**
 * The edits removing a row: the row, and, when the site published that number, the number retired, so no later row
 * can take it.
 */
export function removeEdits(row: RowView, rows: Rows, file: DataFile): ConfigEdit[] {
  if (row.index === undefined) return [];
  const edits: ConfigEdit[] = [{ path: ["private", "anonymousRows", row.index] }];
  const published = file.settings.anonymousRows.some((each) => each.number === row.number);
  if (published && !rows.retired.includes(row.number))
    edits.push({ path: ["private", "retiredNumbers", rows.retired.length], value: row.number });
  return edits;
}

/**
 * The edits restoring a removed row as tallied.yml had it, at the list's end, and taking its number off the retired
 * list, where removing it put it: the file as opened can't have retired it, as no row may have a retired number.
 */
export function restoreEdits(row: RowView, rows: Rows, count: number): ConfigEdit[] {
  const value = { id: row.id, number: row.number, ...(row.level === "default" ? {} : { show: row.level }) };
  const edits: ConfigEdit[] = [{ path: ["private", "anonymousRows", count], value }];
  const at = rows.retired.indexOf(row.number);
  if (at >= 0) edits.push({ path: ["private", "retiredNumbers", at] });
  return edits;
}

/** A row's level choices, Default first. */
export const ROW_LEVELS = ["default", ...ANONYMOUS_SHOW_LEVELS] as const;
