// The one way Tallied runs git: in a work folder that is also its HOME, with the machine's own git config shut out
// (so it can't add hooks, helpers or URL rewrites), hooks off, no prompts, git allowed to use https alone (and a local
// path or file:// URL only when the caller allows it, and never with a token: in tests, and for the write command's
// file:// server URL), and the token, when there is one, given through a credential helper registered for
// https://github.com only, which reads it from the environment, never from a URL or a command line. Each command has a
// time limit and an output limit; on Linux and macOS a command past its time is killed together with every process it
// started (git runs helpers such as git-remote-https as children), so none outlives the run's cleanup. Windows kills
// git alone.

import { spawn } from "node:child_process";

// git runs this as a shell snippet; it prints the token from the environment the run gives git, and nothing else.
const CREDENTIAL_HELPER = '!f() { echo username=x-access-token; echo "password=$TALLIED_GIT_TOKEN"; }; f';
/** Each git command's output limit: a large repo's log runs past Node's default buffer. */
const MAX_GIT_OUTPUT_BYTES = 256 * 1024 * 1024;
/** Each git command's time limit: a command that stalls fails instead of holding the run. */
const GIT_TIMEOUT_MS = 10 * 60 * 1000;

export interface RunnerOptions {
  /** The work folder, also git's HOME. */
  readonly home: string;
  readonly token?: string | undefined;
  /** Also let git use a local path or file:// URL; ignored with a token. Tests, and write-branch.ts's file:// remote. */
  readonly allowLocal?: boolean;
  /** Tests only: a shorter time limit. */
  readonly timeoutMs?: number;
  /** Tests only: a smaller output limit. */
  readonly maxOutputBytes?: number;
}

/** A failed git command: how it failed, in words that name no repo, and never git's own output. */
export class GitError extends Error {
  override readonly name = "GitError";
}

/** The `-c` options every git command runs with: protocols, hooks off, and the credential helper with a token. */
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

/** A function that runs one git command in `cwd` and gives its standard output, or throws a GitError. */
export function gitRunner(options: RunnerOptions): (cwd: string, args: readonly string[]) => Promise<string> {
  const withToken = options.token !== undefined;
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: options.home,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    ...(withToken ? { TALLIED_GIT_TOKEN: options.token } : {}),
  };
  const prefix = gitOptions(withToken, options.allowLocal === true);
  const limits = {
    timeoutMs: options.timeoutMs ?? GIT_TIMEOUT_MS,
    maxBytes: options.maxOutputBytes ?? MAX_GIT_OUTPUT_BYTES,
  };
  return (cwd, args) => runGit([...prefix, ...args], cwd, env, limits);
}

function runGit(
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  limits: { readonly timeoutMs: number; readonly maxBytes: number },
): Promise<string> {
  return new Promise((resolve, reject) => {
    // Its own process group, so a timeout or the output limit can kill git and every child it started (not on Windows; see the header).
    const child = spawn("git", args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "ignore"] });
    const chunks: Buffer[] = [];
    let size = 0;
    let failure: string | undefined;
    const killGroup = (reason: string) => {
      failure ??= reason;
      try {
        if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    };
    const timer = setTimeout(() => killGroup("git didn't finish in time"), limits.timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.byteLength;
      if (size > limits.maxBytes) killGroup("its output was too large");
      else chunks.push(chunk);
    });
    child.on("error", (error: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      const code = typeof error.code === "string" && /^[A-Z0-9_]+$/.test(error.code) ? error.code : "unknown";
      reject(new GitError(`couldn't run git (${code})`));
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (failure !== undefined) reject(new GitError(failure));
      else if (code === 0) resolve(Buffer.concat(chunks).toString("utf8"));
      else if (code !== null) reject(new GitError(`git exited ${code}`));
      else reject(new GitError(`git was stopped (${signal ?? "unknown"})`));
    });
  });
}
