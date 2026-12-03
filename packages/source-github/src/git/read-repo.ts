// Clones a repo without its file contents (a blobless partial clone) and reads its history. Git fetches only the file
// versions `git log --numstat` needs to count lines.
//
// The token reaches git through a credential helper registered for https://github.com only, which reads it from the
// environment, never from a remote URL or a command line; with a token, only https://github.com/<owner>/<repo> remotes
// are accepted, and git may use no other protocol. The machine's own git config is shut out, so it can't add hooks,
// helpers or URL rewrites to the run. Each git command has a time limit. A failure is reported without the remote or
// git's own output, which would name the repo in the run's log.

import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { type LogCommit, logArgs, newNonce, parseLog } from "./log.ts";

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
/** git log of a large repo can run past Node's default output buffer. */
const MAX_LOG_BYTES = 256 * 1024 * 1024;
/** Each git command's limit: a clone or a log that stalls fails instead of holding the run. */
const GIT_TIMEOUT_MS = 10 * 60 * 1000;

export interface ReadRepoInput {
  /** The repo's https address on github.com, or, without a token, a local path or file:// URL in tests. */
  readonly remote: string;
  readonly token?: string;
  /** Where the temporary clone goes. Tests give their own. */
  readonly workRoot?: string;
}

export class ReadRepoError extends Error {}

export async function readRepo(input: ReadRepoInput): Promise<LogCommit[]> {
  if (input.token !== undefined && !isGithubRemote(input.remote)) {
    throw new ReadRepoError("a repo read with a token must be an https://github.com/<owner>/<repo> address");
  }
  const work = await mkdtemp(join(input.workRoot ?? tmpdir(), "tallied-read-"));
  try {
    const git = gitIn(work, input.token);
    await git("clone", work, cloneArgs(input.remote));
    const nonce = newNonce();
    return parseLog(await git("log", join(work, "repo"), logArgs(nonce)), nonce);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function gitIn(work: string, token: string | undefined) {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: work,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    ...(token === undefined ? {} : { TALLIED_GIT_TOKEN: token }),
  };
  const options =
    token === undefined
      ? []
      : [
          "-c",
          "credential.helper=",
          "-c",
          `credential.https://github.com.helper=${CREDENTIAL_HELPER}`,
          "-c",
          "protocol.allow=never",
          "-c",
          "protocol.https.allow=always",
        ];
  return async (step: "clone" | "log", cwd: string, args: readonly string[]): Promise<string> => {
    try {
      const { stdout } = await run("git", [...options, "-c", "core.hooksPath=/dev/null", ...args], {
        cwd,
        env,
        maxBuffer: MAX_LOG_BYTES,
        timeout: GIT_TIMEOUT_MS,
        killSignal: "SIGKILL",
      });
      return stdout;
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      const reason =
        typeof code === "number"
          ? `git exited ${code}`
          : code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER"
            ? "its output was too large"
            : "git didn't finish in time";
      throw new ReadRepoError(`couldn't read a repo's history (${step}: ${reason})`);
    }
  };
}
