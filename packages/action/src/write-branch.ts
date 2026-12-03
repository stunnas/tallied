// The `write` command: commits the leak-tested files from the `read` job to the orphan `tallied` branch, only when
// something changed. The branch is history: each commit replaces the whole tree with the new files. git runs through
// source-github's shared runner, which isolates it, limits it to https, hands it the token through a credential helper
// and bounds each command's time; a failure names the git step and how it failed, never the remote. A file:// remote,
// which only GITHUB_SERVER_URL can give (a workflow can't change it; the smoke test uses one), is written over the
// file protocol and never gets the token. The token is offered to github.com only, so a push to any other https
// server fails for want of it.

import { cp, lstat, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GitError, gitRunner } from "@tallied/source-github";

export const BRANCH = "tallied";
// Written with the Actions bot's address, so GitHub counts these commits as the bot's, never as the user's own work.
const AUTHOR_NAME = "Tallied";
const AUTHOR_EMAIL = "41898282+github-actions[bot]@users.noreply.github.com";
export const AUTHOR = `${AUTHOR_NAME} <${AUTHOR_EMAIL}>`;

export interface WriteInput {
  /** The folder holding the files to publish, as the `read` job uploaded them. */
  readonly filesDir: string;
  /** The repo's https address on github.com, or a file:// URL (see the header). */
  readonly remote: string;
  readonly token?: string;
  /** The run's date in UTC, for the commit message. */
  readonly date: string;
  /** Where the temporary work folder goes. Tests give their own. */
  readonly workRoot?: string;
  /** Tests only: a local path as the remote, without a token. */
  readonly allowLocal?: boolean;
}

export type WriteResult = { readonly changed: false } | { readonly changed: true; readonly commit: string };

export async function writeBranch(input: WriteInput): Promise<WriteResult> {
  const entries = await publishableEntries(input.filesDir);
  const work = await mkdtemp(join(input.workRoot ?? tmpdir(), "tallied-write-"));
  try {
    const local = input.allowLocal === true || input.remote.startsWith("file://");
    const git = gitIn(work, local ? undefined : input.token, local);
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

/** The git command in an argument list, past any leading `-c name=value` pairs: the step a failure names. */
function commandOf(args: readonly string[]): string {
  let index = 0;
  while (args[index] === "-c") index += 2;
  return args[index] ?? "git";
}

function gitIn(cwd: string, token: string | undefined, allowLocal: boolean) {
  const run = gitRunner({ home: cwd, token, allowLocal });
  return async (...args: string[]): Promise<string> => {
    try {
      return await run(cwd, args);
    } catch (error) {
      if (error instanceof GitError) {
        throw new Error(`Couldn't write the tallied branch (${commandOf(args)}: ${error.message}).`);
      }
      throw error;
    }
  };
}
