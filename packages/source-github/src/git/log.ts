// Reads a repo's history with `git log` and parses it into commits with their changed files. File entries are
// NUL-separated (-z), so no file name can be mistaken for a separator. The commit header's separators come from the
// format, and its subject and trailer values come from commit messages, which can hold any control character; so each read uses a
// random nonce in every separator, which no commit written beforehand can contain. Renames are detected (-M) and
// counted under the new path, so moving a file isn't counted as rewriting it. Needs a git with partial clone and
// `%(trailers:key=…,valueonly,separator=…)`, as GitHub's runners have. A read can also list commits without their files,
// which fetches no file contents, or read only given commits (logArgs's scope).

import { randomBytes } from "node:crypto";

/** One commit as git reports it. */
export interface LogCommit {
  readonly sha: string;
  /** Parent SHAs: more than one means a merge. */
  readonly parents: readonly string[];
  readonly authorEmail: string;
  readonly authorName: string;
  /** The author date in strict ISO 8601, with the author's own offset. */
  readonly authorDate: string;
  /** The message's first line, read only for its Conventional Commit type. */
  readonly subject: string;
  /** Each Co-authored-by trailer's value, such as "Mona Lisa <mona@example.com>". */
  readonly coAuthors: readonly string[];
  readonly files: readonly LogFile[];
}

/** A changed file: its path after the change, and its line counts, or undefined for a binary file. */
export interface LogFile {
  readonly path: string;
  readonly added: number | undefined;
  readonly removed: number | undefined;
}

/** A fresh separator nonce: 128 random bits as hex. */
export function newNonce(): string {
  return randomBytes(16).toString("hex");
}

function separators(nonce: string) {
  return { record: `\x1e${nonce}`, field: `\x1f${nonce}`, trailer: `\x1d${nonce}` };
}

export interface LogScope {
  /** List each commit's changed files and line counts. Without them git fetches no file contents. Default true. */
  readonly files?: boolean;
  /** Read only these commits (full SHAs), not HEAD's history. */
  readonly commits?: readonly string[];
}

/**
 * The arguments `git log` runs with, with this read's nonce in its separators: by default HEAD's whole history, newest
 * first, with each commit's files; or only the given commits.
 */
export function logArgs(nonce: string, scope: LogScope = {}): string[] {
  if (!/^[0-9a-f]{32}$/.test(nonce)) throw new Error("the separator nonce must be 32 hex digits");
  const commits = scope.commits;
  if (commits !== undefined && (commits.length === 0 || !commits.every((sha) => /^[0-9a-f]{40}$/.test(sha)))) {
    throw new Error("commits to read must be full SHAs, at least one");
  }
  const record = `%x1e${nonce}`;
  const field = `%x1f${nonce}`;
  const trailers = `%(trailers:key=Co-authored-by,valueonly,separator=%x1d${nonce})`;
  return [
    "-c",
    "core.quotePath=false",
    "log",
    "-z",
    ...(scope.files === false ? [] : ["-M", "--numstat"]),
    `--format=${record}%H${field}%P${field}%ae${field}%an${field}%aI${field}%s${field}${trailers}${field}`,
    ...(commits === undefined ? ["HEAD"] : ["--no-walk=unsorted", ...commits]),
  ];
}

/** Strict ISO 8601 with an offset, as %aI prints it. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/;

// Its error messages reach the run's log (read-repo.ts passes them on), so each is a fixed string: never put anything
// from git's output in one.
export function parseLog(output: string, nonce: string): LogCommit[] {
  const { record: RECORD, field: FIELD, trailer: TRAILER } = separators(nonce);
  const commits: LogCommit[] = [];
  for (const record of output.split(RECORD)) {
    if (record === "") continue;
    const headerEnd = record.indexOf(`${FIELD}\0`);
    if (headerEnd === -1) throw new Error("git log output has a commit without its header's end");
    const [sha, parents, authorEmail, authorName, authorDate, subject, trailers] = record
      .slice(0, headerEnd)
      .split(FIELD);
    if (sha === undefined || !/^[0-9a-f]{40}$/.test(sha) || authorDate === undefined) {
      throw new Error("git log output has a commit header that doesn't parse");
    }
    // A date git prints in another shape (a year past 9999, say) skips the commit rather than the whole repo.
    if (!ISO_DATE.test(authorDate)) continue;
    commits.push({
      sha,
      parents: parents === "" || parents === undefined ? [] : parents.split(" "),
      authorEmail: authorEmail ?? "",
      authorName: authorName ?? "",
      authorDate,
      subject: subject ?? "",
      coAuthors: (trailers ?? "").split(TRAILER).filter((value) => value.trim() !== ""),
      files: parseFiles(record.slice(headerEnd + FIELD.length + 1)),
    });
  }
  return commits;
}

function parseFiles(body: string): LogFile[] {
  const tokens = body.replace(/^\n/, "").split("\0");
  const files: LogFile[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index] ?? "";
    if (token === "") continue;
    // The counts never hold a tab, but a file name can, so only the first two tabs separate fields.
    const first = token.indexOf("\t");
    const second = first === -1 ? -1 : token.indexOf("\t", first + 1);
    if (second === -1) throw new Error("git log output has a file line that doesn't parse");
    const added = token.slice(0, first);
    const removed = token.slice(first + 1, second);
    const path = token.slice(second + 1);
    let finalPath = path;
    if (path === "") {
      // A rename: the old path, then the new one, each in its own NUL-ended field.
      index += 2;
      finalPath = tokens[index] ?? "";
      if (finalPath === "") throw new Error("git log output has a rename without its new path");
    }
    files.push({ path: finalPath, added: lineCount(added), removed: lineCount(removed) });
  }
  return files;
}

function lineCount(text: string): number | undefined {
  if (text === "-") return undefined;
  if (!/^\d+$/.test(text)) throw new Error("git log output has a line count that isn't a number");
  return Number(text);
}
