// What a run has collected before anything is published: every counted repo, public or private, with the groups it
// counts in, and its activity per day. It must never leave the job that collects it; publish() turns it into the data
// file, holding back names and identifiers the user hasn't chosen to show.

import { COMMIT_SIZE_BINS, type CommitType, SUBJECT_LENGTH_BINS } from "../commits/commit-style.ts";
import type { PrFlow } from "../prs/pr-flow.ts";

export interface CollectedRepo {
  /** The repo's node ID. */
  readonly id: string;
  /** The repo's numeric ID, when the source gives one. Never published for a private repo that isn't opted in. */
  readonly databaseId?: number;
  /** owner/name. Never published for a private repo the user hasn't named. */
  readonly name: string;
  /** The owner's node ID, when the source gives one. Treated like the owner's login. */
  readonly ownerId?: string;
  /** Whether the run treats it as private: private on GitHub, or a public repo of a source owner who isn't shown. */
  readonly private: boolean;
  /** Whether GitHub itself says it's private, when the source gives it: `private` also covers repos held back by owner. */
  readonly privateOnGitHub?: boolean;
  /** The labels of the groups the repo counts in, resolved from the config's sources and repos. */
  readonly groups: readonly string[];
  /** Its stars now; published only for a public or named repo. */
  readonly stars?: number;
  /** Its forks now; published only for a public or named repo. */
  readonly forks?: number;
  /** When it was created, as an ISO instant; published, as a day, only for a public or named repo. */
  readonly createdAt?: string;
}

export interface Activity {
  readonly commits: number;
  readonly prsOpened: number;
  readonly prsMerged: number;
  readonly reviews: number;
  readonly issuesOpened: number;
  readonly linesAdded: number;
  readonly linesRemoved: number;
  /** Lines of commits over the import threshold: counted apart, in no language and in neither lines field above. */
  readonly importedAdded: number;
  readonly importedRemoved: number;
}

export interface LanguageLines {
  readonly name: string;
  readonly added: number;
  readonly removed: number;
}

/** How a day's commits are described beyond their count (commits/commit-style.ts has the rules). */
export interface CommitStyle {
  /** Commits by hour of the day, keyed "0" to "23"; an hour with none is left out. */
  readonly commitHours: Readonly<Record<string, number>>;
  /** Commits by Conventional Commit type; a type with none is left out. */
  readonly commitTypes: Readonly<Partial<Record<CommitType, number>>>;
  /** Non-merge commits by size, one entry per COMMIT_SIZE_BINS bin. */
  readonly commitSizes: readonly number[];
  /** Non-merge commits by subject length, one entry per SUBJECT_LENGTH_BINS bin. */
  readonly subjectLengths: readonly number[];
}

/** One repo's activity on one day, in the configured time zone. */
export interface CollectedDay extends Activity, CommitStyle, PrFlow {
  readonly date: string;
  readonly repo: string;
  readonly languages: readonly LanguageLines[];
  /** Each of the day's commits' instants, in ms, for working out sessions across repos. Never published. */
  readonly commitTimes: readonly number[];
  /** Releases the user published that day, in a repo a source owns. */
  readonly releases?: number;
  /** Of the day's counted lines (linesAdded plus linesRemoved), those in test files (languages/test-paths.ts). */
  readonly testLines?: number;
}

/**
 * The user's contributions on one UTC day in private repos no source reads, as GitHub's contribution calendar counts
 * them: a count only, with no type, repo or owner.
 */
export interface ElsewhereDay {
  /** The UTC day, YYYY-MM-DD: GitHub counts these by whole UTC days. */
  readonly date: string;
  readonly contributions: number;
}

export interface Collected {
  readonly generatedAt: string;
  readonly timezone: string;
  readonly repos: readonly CollectedRepo[];
  readonly days: readonly CollectedDay[];
  /** The user's followers now. */
  readonly followers?: number;
  /** Contributions elsewhere over the past year, when on and no source reads a private repo; days with none left out. */
  readonly elsewhere?: readonly ElsewhereDay[];
}

export const ACTIVITY_FIELDS = [
  "commits",
  "prsOpened",
  "prsMerged",
  "reviews",
  "issuesOpened",
  "linesAdded",
  "linesRemoved",
  "importedAdded",
  "importedRemoved",
] as const satisfies readonly (keyof Activity)[];

/** The activity fields that are lines, which an anonymous row at show level "counts" leaves out. */
export const LINE_FIELDS = [
  "linesAdded",
  "linesRemoved",
  "importedAdded",
  "importedRemoved",
] as const satisfies readonly (keyof Activity)[];

/** A commit style that can be added to. */
export interface CommitStyleTotals {
  commitHours: Record<string, number>;
  commitTypes: Partial<Record<CommitType, number>>;
  commitSizes: number[];
  subjectLengths: number[];
}

/** A day's commit style with no commits. */
export function emptyCommitStyle(): CommitStyleTotals {
  return {
    commitHours: {},
    commitTypes: {},
    commitSizes: Array(COMMIT_SIZE_BINS.length).fill(0),
    subjectLengths: Array(SUBJECT_LENGTH_BINS.length).fill(0),
  };
}

/** Adds one commit style into another, in place. */
export function addCommitStyle(into: CommitStyleTotals, from: CommitStyle): void {
  for (const [hour, n] of Object.entries(from.commitHours)) {
    into.commitHours[hour] = (into.commitHours[hour] ?? 0) + n;
  }
  for (const [type, n] of Object.entries(from.commitTypes) as [CommitType, number][]) {
    into.commitTypes[type] = (into.commitTypes[type] ?? 0) + n;
  }
  from.commitSizes.forEach((n, bin) => {
    into.commitSizes[bin] = (into.commitSizes[bin] ?? 0) + n;
  });
  from.subjectLengths.forEach((n, bin) => {
    into.subjectLengths[bin] = (into.subjectLengths[bin] ?? 0) + n;
  });
}

/** The counts a day carries beyond its activity, each left out when zero. */
export const EXTRA_COUNTS = ["releases", "testLines"] as const satisfies readonly (keyof CollectedDay)[];

export function emptyActivity(): { -readonly [K in keyof Activity]: number } {
  return {
    commits: 0,
    prsOpened: 0,
    prsMerged: 0,
    reviews: 0,
    issuesOpened: 0,
    linesAdded: 0,
    linesRemoved: 0,
    importedAdded: 0,
    importedRemoved: 0,
  };
}

/** The owner part of "owner/name". */
export function ownerOf(name: string): string {
  return name.split("/")[0] ?? "";
}

/** The repo part of "owner/name". */
export function shortName(name: string): string {
  return name.split("/").at(-1) ?? name;
}

/** Whether a row has anything to count: any number above zero in it, at any depth (a date or name counts for nothing). */
export function hasActivity(value: unknown): boolean {
  if (typeof value === "number") return value > 0;
  if (Array.isArray(value)) return value.some(hasActivity);
  if (typeof value === "object" && value !== null) return Object.values(value).some(hasActivity);
  return false;
}
