// Reads a repo's history with `git log` and parses it into commits with their changed files. The output is NUL- and
// control-character separated (-z, with %x1e and %x1f in the format), so no file name or message can be mistaken for
// a separator. Renames are detected (-M) and counted under the new path, so moving a file isn't counted as rewriting it.

/** One commit as git reports it. */
export interface LogCommit {
  readonly sha: string;
  /** Parent SHAs: more than one means a merge. */
  readonly parents: readonly string[];
  readonly authorEmail: string;
  readonly authorName: string;
  /** The author date in strict ISO 8601, with the author's own offset. */
  readonly authorDate: string;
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

const RECORD = "\x1e";
const FIELD = "\x1f";
const TRAILER = "\x1d";

/** The arguments `git log` runs with, from the newest commit of HEAD down. */
export const LOG_ARGS = [
  "-c",
  "core.quotePath=false",
  "log",
  "-z",
  "-M",
  "--numstat",
  `--format=${RECORD}%H${FIELD}%P${FIELD}%ae${FIELD}%an${FIELD}%aI${FIELD}%(trailers:key=Co-authored-by,valueonly,separator=%x1d)${FIELD}`,
  "HEAD",
] as const;

export function parseLog(output: string): LogCommit[] {
  const commits: LogCommit[] = [];
  for (const record of output.split(RECORD)) {
    if (record === "") continue;
    const headerEnd = record.indexOf(`${FIELD}\0`);
    if (headerEnd === -1) throw new Error("git log output has a commit without its header's end");
    const [sha, parents, authorEmail, authorName, authorDate, trailers] = record.slice(0, headerEnd).split(FIELD);
    if (sha === undefined || !/^[0-9a-f]{40}$/.test(sha) || authorDate === undefined) {
      throw new Error("git log output has a commit header that doesn't parse");
    }
    commits.push({
      sha,
      parents: parents === "" || parents === undefined ? [] : parents.split(" "),
      authorEmail: authorEmail ?? "",
      authorName: authorName ?? "",
      authorDate,
      coAuthors: (trailers ?? "").split(TRAILER).filter((value) => value.trim() !== ""),
      files: parseFiles(record.slice(headerEnd + 2)),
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
