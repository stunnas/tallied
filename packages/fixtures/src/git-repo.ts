// Builds a real git repository from a readable spec, so tests of the git half run against known history: who committed
// what, when, in which time zone, on which branch. Nothing binary is committed; each repo is made fresh in a temp
// folder and removed afterwards. The git CLI does the work, with the machine's own git config shut out, so the same
// spec gives the same history wherever it runs. Which platforms it's tested on: README → "Run it locally".
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { isCalendarDate } from "@tallied/core";

export interface Person {
  readonly name: string;
  readonly email: string;
}

/** A file's new content: text, a number of generated lines, or null to delete the file. */
export type FileChange = string | { readonly lines: number; readonly prefix?: string } | null;

export interface CommitSpec {
  readonly message: string;
  readonly author: Person;
  /** ISO 8601 with an offset, such as 2026-03-01T23:30:00+09:00; the offset is the commit's time zone. */
  readonly date: string;
  /** Defaults to the author. */
  readonly committer?: Person;
  /** Defaults to `date`. A rebased or cherry-picked commit has a later committer date. */
  readonly committerDate?: string;
  /** Added to the message as Co-authored-by trailers. */
  readonly coAuthors?: readonly Person[];
  readonly files?: Readonly<Record<string, FileChange>>;
  /** The branch the commit goes on; a new branch starts from main's tip. Defaults to main. */
  readonly branch?: string;
  /** Merge this branch into `branch` with a merge commit (no fast-forward); `files` must be empty. */
  readonly merge?: string;
}

export interface RepoSpec {
  readonly commits: readonly CommitSpec[];
}

export interface BuiltRepo {
  readonly dir: string;
  /** Each commit's SHA, in spec order. */
  readonly shas: readonly string[];
  /** Runs git in the repo with the same isolated environment and returns its output. */
  git(...args: string[]): string;
  /** Deletes the repo and the temp folder that holds it. */
  remove(): Promise<void>;
}

/** The prefix of every temp folder the builder makes, so tests can check none is left behind. */
export const TEMP_PREFIX = "tallied-fixture-";

const ISO_WITH_OFFSET = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|[+-](\d{2}):(\d{2}))$/;
/** Lowercase words joined by single slashes or hyphens: no leading hyphen, no empty part, no trailing slash. */
const BRANCH = /^[a-z0-9]+(?:[/-][a-z0-9]+)*$/;

export async function buildRepo(spec: RepoSpec): Promise<BuiltRepo> {
  checkSpec(spec);
  const root = await mkdtemp(join(tmpdir(), TEMP_PREFIX));
  const removeRoot = () => rm(root, { recursive: true, force: true });
  try {
    const dir = join(root, "repo");
    const emptyConfig = join(root, "empty.gitconfig");
    await mkdir(dir);
    await writeFile(emptyConfig, "");
    const env = isolatedEnv(root, emptyConfig);
    // Empty attributes and excludes files, so a machine's global or XDG attributes and ignore rules can't apply.
    const isolation = ["-c", `core.attributesFile=${emptyConfig}`, "-c", `core.excludesFile=${emptyConfig}`];
    const git = (args: readonly string[], extra: Record<string, string> = {}): string =>
      runGit(dir, args, { ...env, ...extra }, isolation);

    // An empty template: no hooks or other files are copied in from wherever git is installed.
    git(["init", "--quiet", "--template=", "--initial-branch=main"]);
    const shas: string[] = [];
    let current = "main";
    const branches = new Set(["main"]);
    for (const [index, commit] of spec.commits.entries()) {
      const branch = commit.branch ?? "main";
      if (branch !== current) {
        git(branches.has(branch) ? ["checkout", "--quiet", branch] : ["checkout", "--quiet", "-b", branch, "main"]);
        branches.add(branch);
        current = branch;
      }
      const identity = identityEnv(commit);
      // For a merge, the current branch's tip, so a merge that makes no commit is caught even right after a branch
      // switch. A merge is never the first commit (checkSpec puts that on main), so a tip always exists.
      const before = commit.merge !== undefined ? git(["rev-parse", "HEAD"]).trim() : undefined;
      if (commit.merge !== undefined) {
        git(["merge", "--no-ff", "--quiet", "-m", fullMessage(commit), commit.merge], identity);
      } else {
        await applyFiles(dir, git, commit.files ?? {});
        git(["commit", "--quiet", "--allow-empty", "-m", fullMessage(commit)], identity);
      }
      const sha = git(["rev-parse", "HEAD"]).trim();
      if (commit.merge !== undefined && sha === before) {
        // git merge exits 0 with "Already up to date" when there's nothing to merge, and makes no commit.
        throw new Error(
          `${where(commit, index)} merges ${commit.merge}, which is already merged, so it made no commit`,
        );
      }
      shas.push(sha);
    }
    return { dir, shas, git: (...args) => git(args), remove: removeRoot };
  } catch (error) {
    // Clean up, but never let a cleanup failure hide the error that stopped the build.
    await removeRoot().catch(() => undefined);
    throw error;
  }
}

function where(commit: CommitSpec, index: number): string {
  return `Fixture commit ${index + 1} ("${commit.message}")`;
}

/** Every rule that can be checked from the spec alone, so a bad spec fails before anything is written to disk. */
function checkSpec(spec: RepoSpec): void {
  if (spec.commits.length === 0) throw new Error("A fixture needs at least one commit");
  const branches = new Set(["main"]);
  spec.commits.forEach((commit, index) => {
    const at = where(commit, index);
    for (const date of [commit.date, commit.committerDate]) {
      if (date !== undefined && !isRealIsoDate(date)) {
        throw new Error(
          `${at} has date ${date}; use a real ISO 8601 time with an offset, such as 2026-03-01T23:30:00+09:00`,
        );
      }
    }
    for (const name of [commit.branch, commit.merge]) {
      if (name !== undefined && !BRANCH.test(name)) throw new Error(`${at} names an invalid branch: ${name}`);
    }
    const branch = commit.branch ?? "main";
    if (commit.merge !== undefined) {
      if (Object.keys(commit.files ?? {}).length > 0) {
        throw new Error(`${at} is a merge and also changes files; put the changes in a commit before it`);
      }
      if (commit.merge === branch) throw new Error(`${at} merges ${branch} into itself`);
      if (!branches.has(commit.merge)) throw new Error(`${at} merges ${commit.merge}, which doesn't exist yet`);
    }
    // Every other branch starts from main's tip, so main needs a commit before anything else can happen.
    if (index === 0 && branch !== "main") throw new Error(`${at} is on ${branch}; the first commit must be on main`);
    branches.add(branch);
    for (const path of Object.keys(commit.files ?? {})) checkPath(path, at);
  });
}

/**
 * A fixture path may use only plain ASCII letters, digits, ".", "_", "~" and "-" in each part, so no ":" (an NTFS stream
 * name such as ".git::$INDEX_ALLOCATION"), space, control character or Unicode trick (characters HFS+ ignores) can
 * reach .git. On top of that it can't be absolute, climb out, end a part in a dot, or name .git in any case or by a
 * Windows short name: "~" is allowed only because that last rule refuses GIT~1 and the like.
 */
function checkPath(path: string, at: string): void {
  if (path.startsWith("/")) throw new Error(`${at} uses an absolute path: ${path}`);
  if (path.includes("\\")) throw new Error(`${at} uses a backslash in a path; use forward slashes: ${path}`);
  const parts = path.split("/");
  if (parts.some((p) => p === "" || p === "." || p === "..")) {
    throw new Error(`${at} has an empty, "." or ".." part in a path: ${path}`);
  }
  if (parts.some((p) => !/^[A-Za-z0-9._~-]+$/.test(p))) {
    throw new Error(`${at} uses a character other than A-Z, a-z, 0-9, ".", "_", "~" or "-" in a path: ${path}`);
  }
  if (parts.some((p) => p.endsWith("."))) {
    throw new Error(`${at} ends a path part in a dot, which Windows drops: ${path}`);
  }
  // macOS and Windows ignore case, so ".GIT" reaches .git there; "GIT~1" is .git's Windows short name.
  if (parts.some((p) => p.toLowerCase() === ".git" || /^git~\d+$/i.test(p))) {
    throw new Error(`${at} writes into .git: ${path}`);
  }
}

function isRealIsoDate(value: string): boolean {
  const m = ISO_WITH_OFFSET.exec(value);
  if (m === null) return false;
  const n = (i: number) => Number(m[i] ?? 0);
  // Real offsets run from -12:00 to +14:00.
  const offsetMinutes = n(8) * 60 + n(9);
  const offsetLimit = m[7]?.startsWith("-") ? 12 * 60 : 14 * 60;
  if (n(4) > 23 || n(5) > 59 || n(6) > 59 || n(9) > 59 || offsetMinutes > offsetLimit) return false;
  return isCalendarDate(value);
}

async function applyFiles(
  dir: string,
  git: (args: readonly string[]) => string,
  files: Readonly<Record<string, FileChange>>,
): Promise<void> {
  for (const [path, change] of Object.entries(files)) {
    if (change === null) {
      git(["rm", "--quiet", "--", path]);
      continue;
    }
    const full = join(dir, ...path.split("/"));
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, typeof change === "string" ? change : generatedLines(change.lines, change.prefix));
  }
  git(["add", "--all"]);
}

/**
 * Writes every UTC offset in git's ISO dates (%aI, %cI) as "Z". Git versions disagree: 2.39 writes "+00:00" and
 * 2.56 writes "Z" for the same date, so a test comparing git's output against expected dates applies this to both.
 */
export function utcAsZ(text: string): string {
  return text.replace(/(\d{2}:\d{2}:\d{2})\+00:00\b/g, "$1Z");
}

/** `count` lines of the form "<prefix> <n>", so a test knows exactly how many lines a change adds. */
export function generatedLines(count: number, prefix = "line"): string {
  if (!Number.isInteger(count) || count < 0) throw new Error(`Generated line count must be a whole number: ${count}`);
  return Array.from({ length: count }, (_, i) => `${prefix} ${i + 1}\n`).join("");
}

function fullMessage(commit: CommitSpec): string {
  const trailers = (commit.coAuthors ?? []).map((p) => `Co-authored-by: ${p.name} <${p.email}>`);
  return trailers.length === 0 ? commit.message : `${commit.message}\n\n${trailers.join("\n")}`;
}

function identityEnv(commit: CommitSpec): Record<string, string> {
  const committer = commit.committer ?? commit.author;
  return {
    GIT_AUTHOR_NAME: commit.author.name,
    GIT_AUTHOR_EMAIL: commit.author.email,
    GIT_AUTHOR_DATE: commit.date,
    GIT_COMMITTER_NAME: committer.name,
    GIT_COMMITTER_EMAIL: committer.email,
    GIT_COMMITTER_DATE: commit.committerDate ?? commit.date,
  };
}

/**
 * The caller's environment without any GIT_ variable, with the global git config replaced by an empty file, the
 * system config and system attributes turned off, and the home and XDG folders pointed at the fixture's own temp
 * folder, so no config, attributes or ignore file on the machine (a signing key, hook path, default branch, line-ending
 * or ignore rule) can change the fixture. runGit also passes empty attributes and excludes files explicitly.
 */
function isolatedEnv(root: string, emptyConfig: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    // Windows variable names ignore case, so git_dir counts as GIT_DIR there.
    if (value !== undefined && !key.toUpperCase().startsWith("GIT_")) env[key] = value;
  }
  return {
    ...env,
    HOME: root,
    USERPROFILE: root,
    XDG_CONFIG_HOME: join(root, "xdg"),
    GIT_CONFIG_GLOBAL: emptyConfig,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_ATTR_NOSYSTEM: "1",
    LC_ALL: "C",
  };
}

function runGit(
  cwd: string,
  args: readonly string[],
  env: Record<string, string>,
  isolation: readonly string[],
): string {
  const fixed = ["-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...isolation];
  try {
    return execFileSync("git", [...fixed, ...args], { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const stderr = (error as { stderr?: unknown }).stderr;
    const detail = typeof stderr === "string" && stderr.trim() !== "" ? `: ${stderr.trim()}` : "";
    throw new Error(`git ${args.join(" ")} failed while building a fixture${detail}`, { cause: error });
  }
}
