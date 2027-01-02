// The words Settings shows its settings in, shared by its sections (settings-sections.tsx) and Review and save's
// summary of what changes (settings-summary.ts), so the two always say the same.
import { type AnonymousShowLevel, DEFAULTS, hourLabel, type ResolvedConfig } from "@tallied/core";
import { plural as cardsPlural } from "@tallied/render-cards/words";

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
  anonymousRows: "Anonymous rows",
  retiredNumbers: "Retired numbers",
  namedOwners: "Owners shown by name",
  namedRepos: "Private repos shown by name",
  firstReviewTimes: "Publish first-review times",
  languagesTop: "Languages before Other",
  languagesMinShare: "Smallest share named",
  languagesHide: "Hidden languages",
  cardLayout: "Layout",
  cardPreset: "Preset",
  cardMode: "Mode",
  languageColors: "Language colors",
  languageMarks: "Language marks",
  languageLogos: "Logos",
  languageColorOverride: "Color for",
  trophies: "Trophies on the profile card",
} as const;

/** Each anonymous row's show level, as Settings and What strangers see name it. */
export const SHOW_LEVELS: Readonly<Record<AnonymousShowLevel, string>> = {
  counts: "Counts",
  lines: "Lines",
  everything: "Everything",
};

/** Whether a setting publishes, in words: the same in Review and save and What strangers see. */
export const publishedWords = (on: boolean) => (on ? "Published" : "Not published");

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

/** A count in words, as the cards word theirs: "1 repo", "3 repos", "1,204 lines changed". */
export const plural = (count: number, one: string, many = `${one}s`) => cardsPlural(count, one, many);

/** A list in words: "1", "1 and 2", "1, 2 and 3". */
export function listed(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** A list of numbers in words, smallest first: "2", "2 and 3", "1, 2 and 4". */
export const numbersText = (numbers: readonly number[]): string =>
  listed([...numbers].sort((a, b) => a - b).map(String));

/** An anonymous row's level in words: its own, or "Default" with the level it takes from the rows'. */
export const rowLevelText = (row: {
  readonly level: AnonymousShowLevel | "default";
  readonly show: AnonymousShowLevel;
}) => (row.level === "default" ? `Default (${SHOW_LEVELS[row.show]})` : SHOW_LEVELS[row.level]);
