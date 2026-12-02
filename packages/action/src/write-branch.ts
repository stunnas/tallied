// The `write` command: commits the leak-tested files from the `read` job to the orphan `tallied` branch, only when
// something changed. The branch is history: each commit replaces the whole tree with the new files. The token reaches
// git through a credential helper that reads it from the environment, never in a remote URL or a command line.

import { execFile } from "node:child_process";
import { cp, lstat, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

export const BRANCH = "tallied";
// Written with the Actions bot's address, so GitHub counts these commits as the bot's, never as the user's own work.
const AUTHOR_NAME = "Tallied";
const AUTHOR_EMAIL = "41898282+github-actions[bot]@users.noreply.github.com";
export const AUTHOR = `${AUTHOR_NAME} <${AUTHOR_EMAIL}>`;

// git runs this as a shell snippet; it prints the token from the environment the run gives git, and nothing else.
const CREDENTIAL_HELPER = '!f() { echo username=x-access-token; echo "password=$TALLIED_GIT_TOKEN"; }; f';

export interface WriteInput {
  /** The folder holding the files to publish, as the `read` job uploaded them. */
  readonly filesDir: string;
  /** The repo's https address, or a local path in tests. */
  readonly remote: string;
  readonly token?: string;
  /** The run's date in UTC, for the commit message. */
  readonly date: string;
  /** Where the temporary work folder goes. Tests give their own. */
  readonly workRoot?: string;
}

export type WriteResult = { readonly changed: false } | { readonly changed: true; readonly commit: string };

export async function writeBranch(input: WriteInput): Promise<WriteResult> {
  const entries = await publishableEntries(input.filesDir);
  const work = await mkdtemp(join(input.workRoot ?? tmpdir(), "tallied-write-"));
  try {
    const git = gitIn(work, input.token);
    await git("init", "--quiet");
    await git("remote", "add", "origin", input.remote);
    const exists = (await git("ls-remote", "--heads", "origin", `refs/heads/${BRANCH}`)).trim() !== "";
    if (exists) {
      await git("fetch", "--quiet", "--depth=1", "origin", `refs/heads/${BRANCH}`);
      await git("checkout", "--quiet", "-B", BRANCH, "FETCH_HEAD");
      await git("rm", "--quiet", "-r", "--ignore-unmatch", ".");
    } else {
      await git("checkout", "--quiet", "--orphan", BRANCH);
    }
    for (const entry of entries) {
      await cp(join(input.filesDir, entry), join(work, entry), { recursive: true });
    }
    await git("add", "--all");
    const staged = (await git("diff", "--cached", "--name-only")).trim();
    if (exists && staged === "") return { changed: false };
    await git(
      "-c",
      `user.name=${AUTHOR_NAME}`,
      "-c",
      `user.email=${AUTHOR_EMAIL}`,
      "commit",
      "--quiet",
      "--author",
      AUTHOR,
      "--message",
      `chore(tallied): update stats for ${input.date}`,
    );
    await git("push", "--quiet", "origin", `HEAD:refs/heads/${BRANCH}`);
    return { changed: true, commit: (await git("rev-parse", "HEAD")).trim() };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/**
 * The top-level entries to commit. The folder comes from the `read` job, but this job can push, so it refuses what
 * `read` never writes, at any depth: a `.git` entry, which git would read as config or a nested repo, and symlinks.
 * An empty folder is refused too, since it means the download went wrong, not that there's nothing to publish.
 */
async function publishableEntries(dir: string): Promise<string[]> {
  const entries = await readdir(dir);
  if (entries.length === 0) throw new Error("The files folder is empty: nothing to commit.");
  await refuseUnsafe(dir);
  return entries;
}

async function refuseUnsafe(dir: string): Promise<void> {
  for (const name of await readdir(dir)) {
    if (name.toLowerCase() === ".git") throw new Error("The files folder holds a .git entry; refusing to commit it.");
    const stat = await lstat(join(dir, name));
    if (stat.isSymbolicLink()) throw new Error("The files folder holds a symlink; refusing to commit it.");
    if (stat.isDirectory()) await refuseUnsafe(join(dir, name));
  }
}

/** The git options that replace any credential helper with one that reads the token from TALLIED_GIT_TOKEN. */
export function credentialArgs(): string[] {
  return ["-c", "credential.helper=", "-c", `credential.helper=${CREDENTIAL_HELPER}`];
}

function gitIn(cwd: string, token: string | undefined) {
  // The user's and the system's git config are left out, so neither can add hooks, helpers or rewrites to this run.
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: cwd,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    ...(token === undefined ? {} : { TALLIED_GIT_TOKEN: token }),
  };
  const helper = token === undefined ? [] : credentialArgs();
  return async (...args: string[]): Promise<string> => {
    const { stdout } = await run("git", [...helper, "-c", "core.hooksPath=/dev/null", ...args], { cwd, env });
    return stdout;
  };
}
