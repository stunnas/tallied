// How a day's commits are described beyond their count: the hour each was made, its Conventional Commit type, its size
// in lines changed, and the sessions they form. Shared by the collector, which fills these in, and the publisher, which
// works out sessions across repos.
//
// - Hour: the hour of the commit's author date in the configured time zone, 0 to 23.
// - Type: the type before the colon of a Conventional Commit subject ("feat: …", "fix(scope)!: …"), in any letter
//   case, when it's one of COMMIT_TYPES; any other subject, merges included, is "none". Only the type is kept, never
//   the subject.
// - Size: a non-merge commit's counted lines, added plus removed, before any co-author share, in COMMIT_SIZE_BINS. A
//   commit over the import threshold falls in the last bin; one with no counted lines (binary or skipped files only)
//   falls in none.
// - Sessions: the user's commits, across every repo a row covers, sorted by time; a gap of more than
//   SESSION_GAP_MINUTES starts a new session. A session belongs to the day of its first commit, and its length is the
//   minutes from its first commit to its last, so a lone commit is a session of 0 minutes.

/** Conventional Commit types, as the Conventional Commits spec and commitlint's conventional config list them. */
export const COMMIT_TYPES = [
  "feat",
  "fix",
  "docs",
  "style",
  "refactor",
  "perf",
  "test",
  "build",
  "ci",
  "chore",
  "revert",
] as const;

/** A commit's type: one of COMMIT_TYPES, or "none" for a subject that isn't a Conventional Commit. */
export type CommitType = (typeof COMMIT_TYPES)[number] | "none";

export const COMMIT_TYPE_KEYS: readonly CommitType[] = [...COMMIT_TYPES, "none"];

const KNOWN_TYPES = new Set<string>(COMMIT_TYPES);
const CONVENTIONAL = /^([a-z]+)(?:\([^()\r\n]*\))?!?: \S/i;

export function commitTypeOf(subject: string): CommitType {
  const type = CONVENTIONAL.exec(subject)?.[1]?.toLowerCase();
  return type !== undefined && KNOWN_TYPES.has(type) ? (type as CommitType) : "none";
}

/**
 * Each size bin's smallest commit, in lines changed: 1-9, 10-49, 50-199, 200-999, 1,000-5,000, and over 5,000 (the
 * import threshold, so the last bin holds the imports).
 */
export const COMMIT_SIZE_BINS = [1, 10, 50, 200, 1000, 5001] as const;

/** The bin a commit of this many lines changed falls in, or undefined for none. */
export function sizeBin(lines: number): number | undefined {
  if (!(lines >= 1)) return undefined;
  let bin = 0;
  for (let index = 0; index < COMMIT_SIZE_BINS.length; index++) {
    if (lines >= (COMMIT_SIZE_BINS[index] ?? Number.POSITIVE_INFINITY)) bin = index;
  }
  return bin;
}

export const SESSION_GAP_MINUTES = 120;

/** A commit's time for sessions: the day it falls on in the configured time zone, and its instant in ms. */
export interface CommitTime {
  readonly date: string;
  readonly at: number;
}

/** Sessions and their minutes per day, from commit times in any order. */
export function sessionsByDate(times: readonly CommitTime[]): Map<string, { sessions: number; minutes: number }> {
  const sorted = [...times].sort((a, b) => a.at - b.at);
  const result = new Map<string, { sessions: number; minutes: number }>();
  let start: CommitTime | undefined;
  let last = 0;
  const close = () => {
    if (start === undefined) return;
    const day = result.get(start.date) ?? { sessions: 0, minutes: 0 };
    day.sessions += 1;
    day.minutes += Math.round((last - start.at) / 60_000);
    result.set(start.date, day);
  };
  for (const time of sorted) {
    if (start === undefined || time.at - last > SESSION_GAP_MINUTES * 60_000) {
      close();
      start = time;
    }
    last = time.at;
  }
  close();
  return result;
}
