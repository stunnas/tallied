// Builds a real git repository from a readable spec, so tests of the git half run against known history: who committed
// what, when, in which time zone, on which branch. Nothing binary is committed; each repo is made fresh in a temp
// folder and removed afterwards. The git CLI does the work, with the user's own git config shut out, so the result is
// the same on every machine.
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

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
  remove(): Promise<void>;
}

const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/;
const BRANCH = /^[a-z0-9][a-z0-9/-]{0,40}$/;

export async function buildRepo(spec: RepoSpec): Promise<BuiltRepo> {
  spec.commits.forEach(checkCommit);
  const root = await mkdtemp(join(tmpdir(), "tallied-fixture-"));
  const dir = join(root, "repo");
  const emptyConfig = join(root, "empty.gitconfig");
  await mkdir(dir);
  await writeFile(emptyConfig, "");
  const env = isolatedEnv(emptyConfig);
  const git = (args: readonly string[], extra: Record<string, string> = {}): string =>
    runGit(dir, args, { ...env, ...extra });

  try {
    git(["init", "--quiet", "--initial-branch=main"]);
    const shas: string[] = [];
    let current = "main";
    const branches = new Set(["main"]);
    for (const commit of spec.commits) {
      const branch = commit.branch ?? "main";
      if (branch !== current) {
        git(branches.has(branch) ? ["checkout", "--quiet", branch] : ["checkout", "--quiet", "-b", branch, "main"]);
        branches.add(branch);
        current = branch;
      }
      const identity = identityEnv(commit);
      if (commit.merge !== undefined) {
        if (!branches.has(commit.merge))
          throw new Error(`Fixture merges branch "${commit.merge}", which doesn't exist yet`);
        git(["merge", "--no-ff", "--quiet", "-m", fullMessage(commit), commit.merge], identity);
      } else {
        await applyFiles(dir, git, commit.files ?? {});
        git(["commit", "--quiet", "--allow-empty", "-m", fullMessage(commit)], identity);
      }
      shas.push(git(["rev-parse", "HEAD"]).trim());
    }
    return { dir, shas, git: (...args) => git(args), remove: () => rm(root, { recursive: true, force: true }) };
  } catch (error) {
    await rm(root, { recursive: true, force: true });
    throw error;
  }
}

function checkCommit(commit: CommitSpec, index: number): void {
  const where = `Fixture commit ${index + 1} ("${commit.message}")`;
  for (const date of [commit.date, commit.committerDate]) {
    if (date !== undefined && !ISO_WITH_OFFSET.test(date)) {
      throw new Error(`${where} has date ${date}; use ISO 8601 with an offset, such as 2026-03-01T23:30:00+09:00`);
    }
  }
  for (const branch of [commit.branch, commit.merge]) {
    if (branch !== undefined && !BRANCH.test(branch)) throw new Error(`${where} names an invalid branch: ${branch}`);
  }
  if (commit.merge !== undefined && Object.keys(commit.files ?? {}).length > 0) {
    throw new Error(`${where} is a merge and also changes files; put the changes in a commit before it`);
  }
  for (const path of Object.keys(commit.files ?? {})) {
    const parts = path.split("/");
    if (
      path.startsWith("/") ||
      path.includes("\\") ||
      parts.some((p) => p === "" || p === "." || p === ".." || p === ".git")
    ) {
      throw new Error(`${where} writes outside the repo or into .git: ${path}`);
    }
  }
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
 * The caller's environment without any GIT_ variable, with the user's global and system git config replaced by an
 * empty file, so a signing key, hook path, default branch or line-ending setting can't change the fixture.
 */
function isolatedEnv(emptyConfig: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && !key.startsWith("GIT_")) env[key] = value;
  }
  return { ...env, GIT_CONFIG_GLOBAL: emptyConfig, GIT_CONFIG_NOSYSTEM: "1", LC_ALL: "C" };
}

function runGit(cwd: string, args: readonly string[], env: Record<string, string>): string {
  // A new repo has only sample hooks, and the empty global config drops any hook path a machine sets.
  const fixed = ["-c", "core.autocrlf=false", "-c", "commit.gpgsign=false"];
  try {
    return execFileSync("git", [...fixed, ...args], { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const stderr = (error as { stderr?: unknown }).stderr;
    const detail = typeof stderr === "string" && stderr.trim() !== "" ? `: ${stderr.trim()}` : "";
    throw new Error(`git ${args.join(" ")} failed while building a fixture${detail}`, { cause: error });
  }
}
