// Turns a repo's parsed history into the user's daily commits and lines. The rules:
//
// - Whose: a commit is the user's when GitHub attributes it to them (api/attributed.ts: its author email is one they
//   verified on their account), or when its author or a co-author has an email in TALLIED_EMAILS or the user's GitHub
//   noreply address (`<id>+<login>@` or `<login>@users.noreply.github.com`), compared without case. So TALLIED_EMAILS
//   is optional: it adds addresses GitHub doesn't link to the account, and co-authors, whom attribution doesn't cover.
//   On an attributed commit, the author's address counts as the user's for the co-author rule below. A commit whose
//   author is a bot ([bot] noreply addresses, or a name ending in [bot]) is left out entirely, co-authors included,
//   which also leaves out Tallied's own commits.
// - Commits: each of the user's commits counts once, merges included, on the day of its author date in the configured
//   time zone (a rebase changes the committer date, not the author date). A commit whose date won't parse is skipped;
//   one whose date parses but whose hour the zone can't give stops the count, since that's the runtime, not the commit.
// - Lines: merges give none. A co-authored commit gives none, all, or an equal share, as coAuthoredLines says (its
//   description in core's schema/config.ts tells users the same; keep the two in step); it's
//   co-authored when someone besides the user is on it: another author or co-author address, not counting bots or
//   empty addresses. Files skippedPath leaves out (vendored, generated, lockfiles), files matching an `exclude` glob,
//   binary files, and paths longer than MAX_CHECKED_PATH give none either. The rest count by languageOfPath.
// - Imports: a commit whose counted lines, added plus removed, are over IMPORT_THRESHOLD (before any co-author share)
//   still counts as a commit, but its lines, shared the same way, go to importedAdded and importedRemoved instead of the
//   language totals.
// - Commit style: each commit's hour and Conventional Commit type (a merge's is none), and each non-merge commit's
//   subject length and size, by the rules in core's commits/commit-style.ts. A commit's size is its counted lines before any share, so a
//   co-authored commit has a size even when it gives no lines. Each commit's instant is kept for sessions.
// - Test lines: of the lines that count toward languages, those in a test file by core's languages/test-paths.ts.
//
// Shares are kept exact until the end, and each day's language totals are rounded then summed, so a day's lines are
// always the sum of its languages. No email, name, message or path is ever returned; of a message, only its type and its subject's length. Git doesn't verify authorship:
// anyone who can push to a counted repo can commit under the user's address.

import {
  byLinesChanged,
  type CommitStyle,
  type CommitStyleTotals,
  commitTypeOf,
  dayFormatter,
  emptyCommitStyle,
  hourFormatter,
  IMPORT_THRESHOLD,
  isTestPath,
  type LanguageLines,
  languageOfPath,
  MAX_CHECKED_PATH,
  type ResolvedConfig,
  sizeBin,
  skippedPath,
  subjectLengthBin,
} from "@tallied/core";
import { compileExclude } from "./exclude.ts";
import type { LogCommit, LogFile } from "./log.ts";

export type CoAuthoredLines = ResolvedConfig["coAuthoredLines"];

export interface Identity {
  /** The addresses in TALLIED_EMAILS. */
  readonly emails: readonly string[];
  /** The user's GitHub login, for their noreply address. */
  readonly login: string;
  /** The full SHAs of the repo's commits GitHub attributes to the user (api/attributed.ts), when read. */
  readonly attributed?: ReadonlySet<string>;
}

export interface CountOptions {
  readonly timezone: string;
  readonly coAuthoredLines: CoAuthoredLines;
  readonly exclude: readonly string[];
}

export interface GitDay extends CommitStyle {
  readonly date: string;
  /** Each commit's instant, in ms, for sessions. */
  readonly commitTimes: readonly number[];
  readonly commits: number;
  readonly linesAdded: number;
  readonly linesRemoved: number;
  readonly languages: readonly LanguageLines[];
  readonly importedAdded: number;
  readonly importedRemoved: number;
  /** Of the day's lines, those in test files (core's languages/test-paths.ts). */
  readonly testLines: number;
}

const BOT_EMAIL = /\[bot\]@users\.noreply\.github\.com$/i;

function isBot(name: string, email: string): boolean {
  return BOT_EMAIL.test(email) || /\[bot\]$/i.test(name.trim());
}

/** A Co-authored-by value's name and email: "Name <email>", or the whole value as the email. */
function trailerPerson(value: string): { name: string; email: string } {
  const match = /^(.*?)<([^<>]*)>\s*$/.exec(value);
  return match === null ? { name: "", email: value.trim() } : { name: match[1] ?? "", email: (match[2] ?? "").trim() };
}

/** True for the user's GitHub noreply address: `<login>@` or `<id>+<login>@users.noreply.github.com`, any case. */
export function isOwnNoreply(email: string, login: string): boolean {
  const lower = email.trim().toLowerCase();
  const at = lower.lastIndexOf("@");
  if (at === -1 || lower.slice(at) !== "@users.noreply.github.com") return false;
  const local = lower.slice(0, at);
  const user = login.toLowerCase();
  return local === user || local.replace(/^\d+\+/, "") === user;
}

function mineTest(identity: Identity): (email: string) => boolean {
  const emails = new Set(identity.emails.map((email) => email.trim().toLowerCase()));
  const login = identity.login.toLowerCase();
  return (email) => {
    const lower = email.trim().toLowerCase();
    if (lower === "" || BOT_EMAIL.test(lower)) return false;
    return emails.has(lower) || isOwnNoreply(lower, login);
  };
}

/** Everyone on a commit, by lowercased address: its author and co-authors, bots and empty addresses left out. */
function peopleOn(commit: LogCommit): Set<string> {
  const people = new Set<string>();
  for (const { name, email } of [
    { name: commit.authorName, email: commit.authorEmail },
    ...commit.coAuthors.map(trailerPerson),
  ]) {
    const lower = email.trim().toLowerCase();
    if (lower !== "" && !isBot(name, lower)) people.add(lower);
  }
  return people;
}

/** The people on a commit who are the user: by address, and its author when GitHub attributes the commit to them. */
function minePeople(identity: Identity): (commit: LogCommit, people: ReadonlySet<string>) => string[] {
  const isMine = mineTest(identity);
  return (commit, people) => {
    const author = commit.authorEmail.trim().toLowerCase();
    const attributed = identity.attributed?.has(commit.sha) === true;
    return [...people].filter((person) => isMine(person) || (attributed && person === author));
  };
}

/** A test for the commits countCommits counts: not a bot's, and with the user as author or co-author. */
export function usersCommit(identity: Identity): (commit: LogCommit) => boolean {
  const mineOn = minePeople(identity);
  return (commit) => !isBot(commit.authorName, commit.authorEmail) && mineOn(commit, peopleOn(commit)).length > 0;
}

type CountedFile = LogFile & { readonly added: number; readonly removed: number };

interface DayTotals extends CommitStyleTotals {
  commitTimes: number[];
  commits: number;
  languages: Map<string, { added: number; removed: number }>;
  importedAdded: number;
  importedRemoved: number;
  testLines: number;
}

export function countCommits(commits: readonly LogCommit[], identity: Identity, options: CountOptions): GitDay[] {
  const mineOn = minePeople(identity);
  const excluded = compileExclude(options.exclude);
  const dayOf = dayFormatter(options.timezone);
  const hourOf = hourFormatter(options.timezone);
  const days = new Map<string, DayTotals>();

  for (const commit of commits) {
    if (isBot(commit.authorName, commit.authorEmail)) continue;
    const people = peopleOn(commit);
    const mine = mineOn(commit, people);
    if (mine.length === 0) continue;

    const date = dayOf(commit.authorDate);
    if (date === undefined) continue;
    const hour = hourOf(commit.authorDate);
    // The date parsed, so an hour that doesn't is the runtime's time zone data failing, not the commit: stop rather than
    // drop the commit from every total.
    if (hour === undefined) throw new Error("couldn't read a commit's hour in the configured time zone");
    const day: DayTotals = days.get(date) ?? {
      commits: 0,
      languages: new Map(),
      importedAdded: 0,
      importedRemoved: 0,
      testLines: 0,
      commitTimes: [],
      ...emptyCommitStyle(),
    };
    days.set(date, day);
    day.commits += 1;
    day.commitTimes.push(new Date(commit.authorDate).getTime());
    day.commitHours[String(hour)] = (day.commitHours[String(hour)] ?? 0) + 1;
    const type = commit.parents.length > 1 ? "none" : commitTypeOf(commit.subject);
    day.commitTypes[type] = (day.commitTypes[type] ?? 0) + 1;

    if (commit.parents.length > 1) continue;
    const subjectBin = subjectLengthBin(commit.subject);
    day.subjectLengths[subjectBin] = (day.subjectLengths[subjectBin] ?? 0) + 1;
    const counted = commit.files.filter(
      (file): file is CountedFile =>
        file.added !== undefined &&
        file.removed !== undefined &&
        file.path.length <= MAX_CHECKED_PATH &&
        skippedPath(file.path) === undefined &&
        !excluded(file.path),
    );
    const total = counted.reduce((sum, file) => sum + file.added + file.removed, 0);
    const bin = sizeBin(total);
    if (bin !== undefined) day.commitSizes[bin] = (day.commitSizes[bin] ?? 0) + 1;

    // Each of the user's addresses is one person, however many of them appear.
    const others = people.size - mine.length;
    const share = others === 0 ? 1 : { none: 0, split: 1 / (others + 1), full: 1 }[options.coAuthoredLines];
    if (share === 0) continue;

    if (total > IMPORT_THRESHOLD) {
      for (const file of counted) {
        day.importedAdded += file.added * share;
        day.importedRemoved += file.removed * share;
      }
      continue;
    }
    for (const file of counted) {
      const name = languageOfPath(file.path);
      const language = day.languages.get(name) ?? { added: 0, removed: 0 };
      language.added += file.added * share;
      language.removed += file.removed * share;
      day.languages.set(name, language);
      if (isTestPath(file.path)) day.testLines += (file.added + file.removed) * share;
    }
  }

  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, day]) => {
      const languages = [...day.languages.entries()]
        .map(([name, lines]) => ({ name, added: Math.round(lines.added), removed: Math.round(lines.removed) }))
        .filter((language) => language.added > 0 || language.removed > 0)
        .sort(byLinesChanged);
      const linesAdded = languages.reduce((sum, l) => sum + l.added, 0);
      const linesRemoved = languages.reduce((sum, l) => sum + l.removed, 0);
      return {
        date,
        commits: day.commits,
        linesAdded,
        linesRemoved,
        languages,
        importedAdded: Math.round(day.importedAdded),
        importedRemoved: Math.round(day.importedRemoved),
        // Rounded on its own, so it's kept within the day's lines, which are each language rounded then summed.
        testLines: Math.min(Math.round(day.testLines), linesAdded + linesRemoved),
        commitHours: day.commitHours,
        commitTypes: day.commitTypes,
        commitSizes: day.commitSizes,
        subjectLengths: day.subjectLengths,
        commitTimes: day.commitTimes,
      };
    });
}
