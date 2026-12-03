// Clones a repo without its file contents (a blobless partial clone) and reads its history. Git fetches only the file
// versions `git log --numstat` needs to count lines. Given `select`, a read first lists every commit with no files
// (which fetches no file contents at all), then reads files only for the selected commits that aren't merges, so a
// large repo with many other authors costs only what the user's own commits changed.
//
// Only https://github.com/<owner>/<repo> remotes are read; `allowLocal` (tests only, and only without a token) also
// lets a local path or file:// URL through. git runs through the shared runner (runner.ts), which isolates it, limits
// it to https, hands it the token through a credential helper and bounds each command's time and output. A failure is
// reported without the remote or git's own output, which would name the repo in the run's log.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type LogCommit, type LogFile, type LogScope, logArgs, newNonce, parseLog } from "./log.ts";
import { GitError, gitRunner } from "./runner.ts";

const GITHUB_REMOTE = /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+(?:\.git)?$/;

/** True for an https://github.com/<owner>/<repo> address, the only kind a token is sent to. */
export function isGithubRemote(remote: string): boolean {
  return GITHUB_REMOTE.test(remote);
}

/** The clone's arguments: blobless and with no checkout, so only the file versions git log needs are fetched. */
export function cloneArgs(remote: string): string[] {
  return ["clone", "--quiet", "--filter=blob:none", "--no-checkout", "--", remote, "repo"];
}

export interface ReadRepoInput {
  /** The repo's https address on github.com. */
  readonly remote: string;
  readonly token?: string;
  /** The commits whose files are read; the others come back with none. Default: every commit's files. */
  readonly select?: (commit: LogCommit) => boolean;
  /** Tests only: also read a local path or file:// URL, without a token. */
  readonly allowLocal?: boolean;
  /** Tests only: how many commits one `git log` call reads files for. */
  readonly commitsPerCall?: number;
  /** Where the temporary clone goes. Tests give their own. */
  readonly workRoot?: string;
}

export class ReadRepoError extends Error {}

/** How many commits one `git log` call reads files for, so the command line stays well inside the system's limit. */
const COMMITS_PER_CALL = 1000;

export async function readRepo(input: ReadRepoInput): Promise<LogCommit[]> {
  const local = input.allowLocal === true && input.token === undefined;
  if (!local && !isGithubRemote(input.remote)) {
    throw new ReadRepoError("a repo read must be an https://github.com/<owner>/<repo> address");
  }
  const work = await mkdtemp(join(input.workRoot ?? tmpdir(), "tallied-read-"));
  try {
    const runGit = gitRunner({ home: work, token: input.token, allowLocal: local });
    const git = async (step: "clone" | "log", cwd: string, args: readonly string[]) => {
      try {
        return await runGit(cwd, args);
      } catch (error) {
        if (error instanceof GitError)
          throw new ReadRepoError(`couldn't read a repo's history (${step}: ${error.message})`);
        throw error;
      }
    };
    await git("clone", work, cloneArgs(input.remote));
    const repo = join(work, "repo");
    const nonce = newNonce();
    const log = async (scope?: LogScope) => {
      const output = await git("log", repo, logArgs(nonce, scope));
      try {
        return parseLog(output, nonce);
      } catch (error) {
        // parseLog's messages describe the output's shape and name nothing, so the reason is kept.
        const reason = error instanceof Error ? error.message : "its output didn't parse";
        throw new ReadRepoError(`couldn't read a repo's history (log: ${reason})`);
      }
    };
    if (input.select === undefined) return await log();
    const selected = (await log({ files: false })).filter(input.select);
    const wanted = selected.filter((commit) => commit.parents.length <= 1).map((commit) => commit.sha);
    const files = new Map<string, readonly LogFile[]>();
    const perCall = input.commitsPerCall ?? COMMITS_PER_CALL;
    for (let start = 0; start < wanted.length; start += perCall) {
      for (const commit of await log({ commits: wanted.slice(start, start + perCall) })) {
        files.set(commit.sha, commit.files);
      }
    }
    return selected.map((commit) => ({ ...commit, files: files.get(commit.sha) ?? [] }));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
