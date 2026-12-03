// Clones a repo without its file contents (a blobless partial clone) and reads its history. Git fetches only the file
// versions `git log --numstat` needs to count lines. The token reaches git through a credential helper that reads it
// from the environment, never in a remote URL or a command line, and the machine's own git config is shut out, so it
// can't add hooks, helpers or URL rewrites to the run.

import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { LOG_ARGS, type LogCommit, parseLog } from "./log.ts";

const run = promisify(execFile);

// git runs this as a shell snippet; it prints the token from the environment the run gives git, and nothing else.
const CREDENTIAL_HELPER = '!f() { echo username=x-access-token; echo "password=$TALLIED_GIT_TOKEN"; }; f';
/** git log of a large repo can run past Node's default output buffer. */
const MAX_LOG_BYTES = 512 * 1024 * 1024;

export interface ReadRepoInput {
  /** The repo's https address, or a local path in tests. */
  readonly remote: string;
  readonly token?: string;
  /** Where the temporary clone goes. Tests give their own. */
  readonly workRoot?: string;
}

export async function readRepo(input: ReadRepoInput): Promise<LogCommit[]> {
  const work = await mkdtemp(join(input.workRoot ?? tmpdir(), "tallied-read-"));
  try {
    const git = gitIn(work, input.token);
    await git("clone", "--quiet", "--filter=blob:none", "--no-checkout", "--", input.remote, "repo");
    const repo = gitIn(join(work, "repo"), input.token);
    return parseLog(await repo(...LOG_ARGS));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function gitIn(cwd: string, token: string | undefined) {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: cwd,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    ...(token === undefined ? {} : { TALLIED_GIT_TOKEN: token }),
  };
  const helper =
    token === undefined ? [] : ["-c", "credential.helper=", "-c", `credential.helper=${CREDENTIAL_HELPER}`];
  return async (...args: string[]): Promise<string> => {
    const { stdout } = await run("git", [...helper, "-c", "core.hooksPath=/dev/null", ...args], {
      cwd,
      env,
      maxBuffer: MAX_LOG_BYTES,
    });
    return stdout;
  };
}
