// The words Settings shows its settings in, shared by its sections (settings-sections.tsx) and Review and save's
// summary of what changes (settings-summary.ts), so the two always say the same.
import { type AnonymousShowLevel, DEFAULTS, hourLabel, type ResolvedConfig } from "@tallied/core";

/** Each setting's name, as its row in Settings shows it. */
export const NAMES = {
  countReposYouDontOwn: "Count repos you don't own",
  coAuthoredLines: "Lines in shared commits",
  timezone: "Time zone",
  scheduleHour: "Publishes from",
  exclude: "Excluded paths",
  privateDefault: "Private repos",
  showCount: "Publish how many private repos",
  anonymousShow: "Private projects show",
} as const;

/** Each anonymous row's show level, as Settings and What strangers see name it. */
export const SHOW_LEVELS: Readonly<Record<AnonymousShowLevel, string>> = {
  counts: "Counts",
  lines: "Lines",
  everything: "Everything",
};

/** The count of private repos in words, the same in the section list and signed out. */
export const countWords = (on: boolean) => (on ? "Count published" : "Count not published");

/** One excluded path, as the summary names it; `n` numbers it, as its field in Settings is named. */
export const excludedPath = (n?: number) => (n === undefined ? "Excluded path" : `Excluded path ${n}`);

/** Each way of counting lines in shared commits, as its pill shows it. */
export const COAUTHORED_LABELS: Readonly<Record<ResolvedConfig["coAuthoredLines"], string>> = {
  none: "None",
  split: "Split",
  full: "Full",
};

/** The time zone list's first item, which unsets the zone. */
export const UNSET_ZONE = "Not set (UTC)";

/** The hour list's first item, which unsets the hour. */
export const UNSET_HOUR = `Not set (${hourLabel(DEFAULTS.scheduleHour)})`;

/** The hour a run publishes from, as a time: 6 reads "06:00", and tallied.yml's default says so. */
export function hourText(hour: number | "default"): string {
  return hour === "default" ? `${hourLabel(DEFAULTS.scheduleHour)} (default)` : hourLabel(hour);
}
