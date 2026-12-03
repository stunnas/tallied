// Turns a repo's parsed history into the user's daily commits and lines. The rules:
//
// - Whose: a commit is the user's when its author or a co-author has an email in TALLIED_EMAILS or the user's GitHub
//   noreply address (`<id>+<login>@` or `<login>@users.noreply.github.com`), compared without case. A bot author
//   ([bot] noreply addresses, or a name ending in [bot]) is never the user, which also leaves out Tallied's own commits.
// - Commits: each of the user's commits counts once, merges included, on the day of its author date in the configured
//   time zone (a rebase changes the committer date, not the author date).
// - Lines: merges give none. A co-authored commit (more than one distinct person) gives none, all, or an equal share,
//   as coAuthoredLines says. Files skippedPath leaves out (vendored, generated, lockfiles), files matching an `exclude`
//   glob, binary files, and paths too long to check give none either. The rest count by languageOfPath.
// - Imports: a commit whose counted lines, added plus removed, are over IMPORT_THRESHOLD still counts as a commit, but
//   its lines go to importedAdded and importedRemoved instead of the language totals.
//
// Shares are kept exact until the end, and each day's language totals are rounded then summed, so a day's lines are
// always the sum of its languages. No email, name or message is ever returned.

import { languageOfPath, skippedPath } from "@tallied/core";
import { compileExclude } from "./exclude.ts";
import type { LogCommit } from "./log.ts";

export const IMPORT_THRESHOLD = 5000;
/** Paths longer than this aren't given a language or checked against globs; their lines don't count. */
export const MAX_COUNTED_PATH = 1024;

export type CoAuthoredLines = "none" | "split" | "full";

export interface Identity {
  /** The addresses in TALLIED_EMAILS. */
  readonly emails: readonly string[];
  /** The user's GitHub login, for their noreply address. */
  readonly login: string;
}

export interface CountOptions {
  readonly timezone: string;
  readonly coAuthoredLines: CoAuthoredLines;
  readonly exclude: readonly string[];
}

export interface LanguageCount {
  readonly name: string;
  readonly added: number;
  readonly removed: number;
}

export interface GitDay {
  readonly date: string;
  readonly commits: number;
  readonly linesAdded: number;
  readonly linesRemoved: number;
  readonly languages: readonly LanguageCount[];
  readonly importedAdded: number;
  readonly importedRemoved: number;
}

const BOT_EMAIL = /\[bot\]@users\.noreply\.github\.com$/i;

function isBot(name: string, email: string): boolean {
  return BOT_EMAIL.test(email) || /\[bot\]$/i.test(name.trim());
}

/** The email in a "Name <email>" trailer value, or the whole value when it has no angle brackets. */
function trailerEmail(value: string): string {
  const match = /<([^<>]*)>\s*$/.exec(value);
  return (match?.[1] ?? value).trim();
}

function mineTest(identity: Identity): (email: string) => boolean {
  const emails = new Set(identity.emails.map((email) => email.trim().toLowerCase()));
  const login = identity.login.toLowerCase();
  return (email) => {
    const lower = email.trim().toLowerCase();
    if (lower === "" || BOT_EMAIL.test(lower)) return false;
    if (emails.has(lower)) return true;
    const at = lower.lastIndexOf("@");
    if (lower.slice(at) !== "@users.noreply.github.com") return false;
    const local = lower.slice(0, at);
    return local === login || local.replace(/^\d+\+/, "") === login;
  };
}

/** The calendar day an instant falls on in a time zone, as YYYY-MM-DD. */
export function dayIn(isoDate: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(isoDate));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

interface DayTotals {
  commits: number;
  languages: Map<string, { added: number; removed: number }>;
  importedAdded: number;
  importedRemoved: number;
}

export function countCommits(commits: readonly LogCommit[], identity: Identity, options: CountOptions): GitDay[] {
  const isMine = mineTest(identity);
  const excluded = compileExclude(options.exclude);
  const days = new Map<string, DayTotals>();

  for (const commit of commits) {
    if (isBot(commit.authorName, commit.authorEmail)) continue;
    const people = new Set([commit.authorEmail, ...commit.coAuthors.map(trailerEmail)].map((e) => e.toLowerCase()));
    const mine = [...people].filter(isMine);
    if (mine.length === 0) continue;

    const date = dayIn(commit.authorDate, options.timezone);
    const day = days.get(date) ?? { commits: 0, languages: new Map(), importedAdded: 0, importedRemoved: 0 };
    days.set(date, day);
    day.commits += 1;

    if (commit.parents.length > 1) continue;
    // Each of the user's addresses is one person, however many of them appear.
    const others = people.size - mine.length;
    const share = others === 0 ? 1 : { none: 0, split: 1 / (others + 1), full: 1 }[options.coAuthoredLines];
    if (share === 0) continue;

    const counted = commit.files.filter(
      (file) =>
        file.added !== undefined &&
        file.removed !== undefined &&
        file.path.length <= MAX_COUNTED_PATH &&
        skippedPath(file.path) === undefined &&
        !excluded(file.path),
    );
    const total = counted.reduce((sum, file) => sum + (file.added ?? 0) + (file.removed ?? 0), 0);
    if (total > IMPORT_THRESHOLD) {
      for (const file of counted) {
        day.importedAdded += (file.added ?? 0) * share;
        day.importedRemoved += (file.removed ?? 0) * share;
      }
      continue;
    }
    for (const file of counted) {
      const name = languageOfPath(file.path);
      const language = day.languages.get(name) ?? { added: 0, removed: 0 };
      language.added += (file.added ?? 0) * share;
      language.removed += (file.removed ?? 0) * share;
      day.languages.set(name, language);
    }
  }

  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, day]) => {
      const languages = [...day.languages.entries()]
        .map(([name, lines]) => ({ name, added: Math.round(lines.added), removed: Math.round(lines.removed) }))
        .filter((language) => language.added > 0 || language.removed > 0)
        .sort((a, b) => b.added + b.removed - (a.added + a.removed) || (a.name < b.name ? -1 : 1));
      return {
        date,
        commits: day.commits,
        linesAdded: languages.reduce((sum, l) => sum + l.added, 0),
        linesRemoved: languages.reduce((sum, l) => sum + l.removed, 0),
        languages,
        importedAdded: Math.round(day.importedAdded),
        importedRemoved: Math.round(day.importedRemoved),
      };
    });
}
