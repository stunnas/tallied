// How a day's commits are described beyond their count: the hour each was made, its Conventional Commit type, its
// subject's length, its size in lines changed, and the sessions they form. The collector fills these in, the publisher works out sessions across
// repos, and the data file's schema takes its type keys, size bins, and session and size descriptions from here.
//
// - Hour: the hour of the commit's author date in the configured time zone, 0 to 23.
// - Type: the type before the colon of a Conventional Commit subject ("feat: …", "fix(scope)!: …"), in any letter
//   case, when it's one of COMMIT_TYPES; any other subject is "none", and so is every merge, whatever its subject (a
//   merge titled like its PR would otherwise count that type a second time). Only the type is kept, never the subject.
// - Subject length: a non-merge commit's subject in characters (code points), in SUBJECT_LENGTH_BINS. Merges have none,
//   since their subjects are mostly made by GitHub. Only the bin is kept.
// - Size: a non-merge commit's counted lines, added plus removed, before any co-author share, in COMMIT_SIZE_BINS. A
//   commit over IMPORT_THRESHOLD falls in the last bin; one with no counted lines (binary, skipped or excluded files
//   only) falls in none.
// - Sessions: the user's commits, across every repo a row covers, sorted by time; a gap of more than
//   SESSION_GAP_MINUTES starts a new session. A session belongs to the day of its first commit, and its length is the
//   minutes from its first commit to its last, so a lone commit is a session of 0 minutes. Each session also falls in
//   one of SESSION_LENGTH_BINS by its length.

/** Conventional Commit types: commitlint's conventional config's list (the spec itself defines feat and fix). */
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
 * A commit whose counted lines, added plus removed, are over this is an import: its lines are counted apart from the
 * user's own, in no language.
 */
export const IMPORT_THRESHOLD = 5000;

/** Each size bin's smallest commit, in lines changed; the last bin holds the imports. */
export const COMMIT_SIZE_BINS = [1, 10, 50, 200, 1000, IMPORT_THRESHOLD + 1] as const;

/** Each size bin's range in lines changed, both ends included; the last has no upper end. */
export const COMMIT_SIZE_RANGES: readonly { readonly from: number; readonly to: number | undefined }[] =
  COMMIT_SIZE_BINS.map((low, index) => {
    const next = COMMIT_SIZE_BINS[index + 1];
    return { from: low, to: next === undefined ? undefined : next - 1 };
  });

/** The size bins as text, such as "1-9, 10-49, …, over 5,000". */
export const COMMIT_SIZE_BIN_TEXT = COMMIT_SIZE_RANGES.map(({ from, to }) =>
  to === undefined
    ? `over ${(from - 1).toLocaleString("en-US")}`
    : `${from.toLocaleString("en-US")}-${to.toLocaleString("en-US")}`,
).join(", ");

/** The bin a commit of this many lines changed falls in, or undefined for none. */
export function sizeBin(lines: number): number | undefined {
  if (!(lines >= 1)) return undefined;
  let bin = 0;
  for (let index = 0; index < COMMIT_SIZE_BINS.length; index++) {
    if (lines >= (COMMIT_SIZE_BINS[index] ?? Number.POSITIVE_INFINITY)) bin = index;
  }
  return bin;
}

/** Bins as text, such as "0-29, 30-49, …, 100 or more", from each bin's smallest value. */
function binText(lows: readonly number[], unit = ""): string {
  return lows
    .map((low, index) => {
      const next = lows[index + 1];
      return next === undefined ? `${low}${unit} or more` : `${low}-${next - 1}${unit}`;
    })
    .join(", ");
}

/** The bin `value` falls in, given each bin's smallest value in order; undefined below the first. */
function binOf(lows: readonly number[], value: number): number | undefined {
  let bin: number | undefined;
  lows.forEach((low, index) => {
    if (value >= low) bin = index;
  });
  return bin;
}

/** Each subject-length bin's shortest subject, in characters. */
export const SUBJECT_LENGTH_BINS = [0, 30, 50, 72, 100] as const;

export const SUBJECT_LENGTH_BIN_TEXT = binText(SUBJECT_LENGTH_BINS);

/** The bin a commit subject falls in by its length in characters (code points). */
export function subjectLengthBin(subject: string): number {
  return binOf(SUBJECT_LENGTH_BINS, Array.from(subject).length) ?? 0;
}

export const SESSION_GAP_MINUTES = 120;

/**
 * Each session-length bin's shortest session, in minutes: under 30, 30 to 59, 60 to 120, and over two hours, so a
 * session's length against 30 minutes and two hours can be read from its bin.
 */
export const SESSION_LENGTH_BINS = [0, 30, 60, 121] as const;

export const SESSION_LENGTH_BIN_TEXT = binText(SESSION_LENGTH_BINS, " minutes");

/** The bin a session of this many minutes falls in. */
export function sessionLengthBin(minutes: number): number {
  return binOf(SESSION_LENGTH_BINS, minutes) ?? 0;
}

/** A commit's time for sessions: the day it falls on in the configured time zone, and its instant in ms. */
export interface CommitTime {
  readonly date: string;
  readonly at: number;
}

/** A day's sessions: how many started that day, their minutes summed, and how many fall in each length bin. */
export interface DaySessions {
  sessions: number;
  minutes: number;
  lengths: number[];
}

/** Sessions, their minutes and their lengths per day, from commit times in any order. */
export function sessionsByDate(times: readonly CommitTime[]): Map<string, DaySessions> {
  const sorted = [...times].sort((a, b) => a.at - b.at);
  const result = new Map<string, DaySessions>();
  let start: CommitTime | undefined;
  let last = 0;
  const close = () => {
    if (start === undefined) return;
    const day = result.get(start.date) ?? {
      sessions: 0,
      minutes: 0,
      lengths: Array(SESSION_LENGTH_BINS.length).fill(0),
    };
    const minutes = Math.round((last - start.at) / 60_000);
    day.sessions += 1;
    day.minutes += minutes;
    const bin = sessionLengthBin(minutes);
    day.lengths[bin] = (day.lengths[bin] ?? 0) + 1;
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
