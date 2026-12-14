// GitHub, reached through the gh CLI, so the command uses the login gh already has and no token passes through this
// code. Every call goes to `gh api` with its arguments as an array (no shell), the request body on stdin, and `-i`, so
// the status line and headers come back with the body whatever the status.

import { spawn } from "node:child_process";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface Answer {
  readonly status: number;
  /** Header names in lowercase. */
  readonly headers: ReadonlyMap<string, string>;
  /** The parsed JSON body, or undefined when there's none or it isn't JSON. */
  readonly body: unknown;
}

/** One API request: a path below the API root, such as `repos/octo/stats`, and a JSON body for writes. */
export type Api = (method: Method, path: string, body?: unknown) => Promise<Answer>;

export interface Ran {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs a program with its arguments as an array, writing input to its stdin; never through a shell. */
export function run(program: string, args: readonly string[], input?: string): Promise<Ran> {
  return new Promise((resolve) => {
    const child = spawn(program, args, { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => err.push(chunk));
    child.on("error", (error) => resolve({ code: 127, stdout: "", stderr: error.message }));
    child.on("close", (code) =>
      resolve({ code: code ?? 1, stdout: Buffer.concat(out).toString(), stderr: Buffer.concat(err).toString() }),
    );
    child.stdin.end(input ?? "");
  });
}

/** The Api over `gh api`. */
export function ghApi(runner: typeof run = run): Api {
  return async (method, path, body) => {
    const args = ["api", "--method", method, "-i", "-H", "X-GitHub-Api-Version: 2022-11-28", path];
    if (body !== undefined) args.push("--input", "-");
    const ran = await runner("gh", args, body === undefined ? undefined : JSON.stringify(body));
    const answer = parseIncluded(ran.stdout);
    if (answer === undefined) throw new Error(`gh api ${method} ${path} gave no HTTP answer (exit ${ran.code}).`);
    return answer;
  };
}

/** Splits `gh api -i` output into its status, headers and JSON body; undefined when there's no status line. */
export function parseIncluded(text: string): Answer | undefined {
  const split = /\r?\n\r?\n/.exec(text);
  const head = split === null ? text : text.slice(0, split.index);
  const rest = split === null ? "" : text.slice(split.index + split[0].length);
  const [statusLine = "", ...headerLines] = head.split(/\r?\n/);
  const status = /^HTTP\/[\d.]+ (\d{3})\b/.exec(statusLine);
  if (status === null) return undefined;
  const headers = new Map<string, string>();
  for (const line of headerLines) {
    const colon = line.indexOf(":");
    if (colon > 0) headers.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
  }
  let body: unknown;
  try {
    body = rest.trim() === "" ? undefined : JSON.parse(rest);
  } catch {
    body = undefined;
  }
  return { status: Number(status[1]), headers, body };
}

/** A field of a JSON object, or undefined. */
export function field(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>)[name] : undefined;
}

/** The message GitHub gave with an error, for a problem line; never the request. */
export function reason(answer: Answer): string {
  const message = field(answer.body, "message");
  return typeof message === "string" && message !== "" ? `${answer.status} ${message}` : String(answer.status);
}
