// What a run has collected before anything is published: every counted repo, public or private, with the groups it
// counts in, and its activity per day. It must never leave the job that collects it; publish() turns it into the data
// file, holding back names and identifiers the user hasn't chosen to show.

export interface CollectedRepo {
  /** The repo's node ID. */
  readonly id: string;
  /** The repo's numeric ID, when the source gives one. Never published for a private repo that isn't opted in. */
  readonly databaseId?: number;
  /** owner/name. Never published for a private repo the user hasn't named. */
  readonly name: string;
  /** The owner's node ID, when the source gives one. Treated like the owner's login. */
  readonly ownerId?: string;
  readonly private: boolean;
  /** The labels of the groups the repo counts in, resolved from the config's sources and repos. */
  readonly groups: readonly string[];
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

/** One repo's activity on one day, in the configured time zone. */
export interface CollectedDay extends Activity {
  readonly date: string;
  readonly repo: string;
  readonly languages: readonly LanguageLines[];
}

export interface Collected {
  readonly generatedAt: string;
  readonly timezone: string;
  readonly repos: readonly CollectedRepo[];
  readonly days: readonly CollectedDay[];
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
