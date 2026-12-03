// Clones a repo without its file contents (a blobless partial clone) and reads its history. Git fetches only the file
// versions `git log --numstat` needs to count lines. Given `select`, a read first lists every commit with no files
// (which fetches no file contents at all), then reads files only for the selected commits that aren't merges, so a
// large repo with many other authors costs only what the user's own commits changed.
//
// Only https://github.com/<owner>/<repo> remotes are read, over https alone; `allowLocal` (tests only, and only
// without a token) also lets a local path or file:// URL through. The token reaches git through a credential helper registered for
// https://github.com only, which reads it from the environment, never from a remote URL or a command line. The
// machine's own git config is shut out, so it can't add hooks, helpers or URL rewrites to the run. Each git command has
// a time limit. A failure is reported without the remote or git's own output, which would name the repo in the run's
// log.

import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { type LogCommit, type LogFile, type LogScope, logArgs, newNonce, parseLog } from "./log.ts";

const run = promisify(execFile);

// git runs this as a shell snippet; it prints the token from the environment the run gives git, and nothing else.
const CREDENTIAL_HELPER = '!f() { echo username=x-access-token; echo "password=$TALLIED_GIT_TOKEN"; }; f';
const GITHUB_REMOTE = /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+(?:\.git)?$/;

/** True for an https://github.com/<owner>/<repo> address, the only kind a token is sent to. */
export function isGithubRemote(remote: string): boolean {
  return GITHUB_REMOTE.test(remote);
}

/** The clone's arguments: blobless and with no checkout, so only the file versions git log needs are fetched. */
export function cloneArgs(remote: string): string[] {
  return ["clone", "--quiet", "--filter=blob:none", "--no-checkout", "--", remote, "repo"];
}
/** Each git command's output limit: a large repo's log runs past Node's default buffer. */
const MAX_GIT_OUTPUT_BYTES = 256 * 1024 * 1024;
/** Each git command's limit: a clone or a log that stalls fails instead of holding the run. */
const GIT_TIMEOUT_MS = 10 * 60 * 1000;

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
    const git = gitIn(work, input.token, local);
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

/** The `-c` options every git command in a read runs with: protocols, and the credential helper when there's a token. */
export function gitOptions(withToken: boolean, local: boolean): string[] {
  return [
    "-c",
    "protocol.allow=never",
    "-c",
    "protocol.https.allow=always",
    ...(local && !withToken ? ["-c", "protocol.file.allow=always"] : []),
    ...(withToken
      ? ["-c", "credential.helper=", "-c", `credential.https://github.com.helper=${CREDENTIAL_HELPER}`]
      : []),
    "-c",
    "core.hooksPath=/dev/null",
  ];
}

function gitIn(work: string, token: string | undefined, local: boolean) {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: work,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    ...(token === undefined ? {} : { TALLIED_GIT_TOKEN: token }),
  };
  const options = gitOptions(token !== undefined, local);
  return async (step: "clone" | "log", cwd: string, args: readonly string[]): Promise<string> => {
    try {
      const { stdout } = await run("git", [...options, ...args], {
        cwd,
        env,
        maxBuffer: MAX_GIT_OUTPUT_BYTES,
        timeout: GIT_TIMEOUT_MS,
        killSignal: "SIGKILL",
      });
      return stdout;
    } catch (error) {
      throw new ReadRepoError(`couldn't read a repo's history (${step}: ${failureReason(error)})`);
    }
  };
}

/** Why git failed, in words that name no repo: an exit code, a known Node error code, or a signal. */
export function failureReason(error: unknown): string {
  const { code, signal, killed } = (error ?? {}) as { code?: unknown; signal?: unknown; killed?: unknown };
  if (typeof code === "number") return `git exited ${code}`;
  if (code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") return "its output was too large";
  if (killed === true && signal === "SIGKILL") return "git didn't finish in time";
  if (typeof code === "string" && /^[A-Z0-9_]+$/.test(code)) return `couldn't run git (${code})`;
  if (typeof signal === "string" && /^SIG[A-Z0-9]+$/.test(signal)) return `git was stopped (${signal})`;
  return "git failed";
}
