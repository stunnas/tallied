// Rules a JSON Schema can't express that the config and the data file share, so both files are held to the same
// standard: the publishing settings (which sources, which private repos are named or anonymous, which numbers are
// retired, which owners are named), real calendar dates and real time zones.
import { type Issue, pointer, repeatIssues } from "./issues.ts";

export interface PublishingSettings {
  readonly sources: readonly string[];
  readonly anonymousRows: readonly { readonly id: string; readonly number: number }[];
  readonly retiredNumbers: readonly number[];
  readonly namedRepos: readonly string[];
  readonly namedOwners: readonly string[];
}

/** Where each list lives in its file, as a path to the list's item at `index`. */
export interface PublishingPaths {
  readonly source: (index: number) => string;
  readonly anonymousRow: (index: number) => string;
  readonly anonymousNumber: (index: number) => string;
  readonly retiredNumber: (index: number) => string;
  readonly namedRepo: (index: number) => string;
  readonly namedOwner: (index: number) => string;
}

export function publishingIssues(settings: PublishingSettings, paths: PublishingPaths): Issue[] {
  const same = (value: string) => value;
  const named = new Set(settings.namedRepos);
  const issues = [
    ...repeatIssues(settings.sources, same, paths.source, "repeats another source"),
    ...repeatIssues(settings.anonymousRows, (row) => row.id, paths.anonymousRow, "lists this repo twice"),
    // A label stays on its repo, so two rows can't share a number.
    ...repeatIssues(
      settings.anonymousRows,
      (row) => String(row.number),
      paths.anonymousNumber,
      "repeats another anonymous row's number",
    ),
    ...repeatIssues(settings.retiredNumbers, String, paths.retiredNumber, "repeats another retired number"),
    ...repeatIssues(settings.namedRepos, same, paths.namedRepo, "lists this repo twice"),
    // Logins are case-insensitive on GitHub.
    ...repeatIssues(settings.namedOwners, (o) => o.toLowerCase(), paths.namedOwner, "lists this owner twice"),
  ];
  // A retired number stays retired, so no row can take it and be read as the removed row's repo.
  const retired = new Set(settings.retiredNumbers);
  settings.anonymousRows.forEach(({ number }, index) => {
    if (retired.has(number)) {
      issues.push({
        path: paths.anonymousNumber(index),
        message: "is a retired number; a removed row's number is never used again",
      });
    }
  });
  settings.anonymousRows.forEach(({ id }, index) => {
    if (named.has(id)) {
      issues.push({
        path: paths.anonymousRow(index),
        message: "is also a named repo; a repo is either named or anonymous",
      });
    }
  });
  return issues;
}

/** How two repo references compare: owner/name is case-insensitive on GitHub, node IDs are not. */
export function repoKey(ref: string): string {
  return ref.includes("/") ? ref.toLowerCase() : ref;
}

/** True when the zone is one this runtime's time-zone data knows. A zone it doesn't know would throw when used. */
export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

/** True when the `YYYY-MM-DD` at the start of `date` (its shape already checked by the caller) names a real day, so
 * 2026-02-31 is refused. */
export function isCalendarDate(date: string): boolean {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) return false;
  // setUTCFullYear, not Date.UTC, which would read years 0-99 as 1900-1999.
  const parsed = new Date(0);
  parsed.setUTCFullYear(year, month - 1, day);
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

/** Issues for rows whose `date` field isn't a real day. */
export function calendarIssues(rows: readonly { date: string }[], table: string): Issue[] {
  const issues: Issue[] = [];
  rows.forEach((row, index) => {
    if (!isCalendarDate(row.date)) issues.push({ path: pointer(table, index, "date"), message: "is not a real date" });
  });
  return issues;
}
