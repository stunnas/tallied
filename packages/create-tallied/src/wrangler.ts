// Cloudflare, through its CLI, wrangler: signing in, and deploying the sign-in Worker (packages/worker) with its
// settings and secrets. wrangler isn't a dependency of this package: it's run with npm's `exec` at one exact version,
// WRANGLER_VERSION, and only when someone sets up sign-in, so a setup without it downloads nothing.
//
// Each run of wrangler starts in a new private folder (mode 0700) holding only the Worker's source and its config, so
// no .env or wrangler config from wherever the command was started can change what it does; the folder is removed
// afterwards. Secrets go to wrangler on stdin, never as an argument or in a file. wrangler's own telemetry is turned off.
// Its login, made with `wrangler login` in the browser, is wrangler's: it keeps it where it keeps it, until
// `wrangler logout`.

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { NOT_STARTED, type Ran, run } from "./github.ts";

/** The one wrangler version this command runs. */
export const WRANGLER_VERSION = "4.173.1";

/** The Workers runtime date the Worker is deployed for. */
export const COMPATIBILITY_DATE = "2026-12-01";

/** How long one wrangler call may take: the first downloads wrangler (about 100MB), so this is generous. */
export const WRANGLER_TIMEOUT_MS = 10 * 60_000;

export interface Account {
  readonly id: string;
  readonly name: string;
}

/** What a deploy gave: the Worker's address, or why there's none. */
export type Deployed = { readonly url: string } | { readonly problem: string };

/** Cloudflare as the sign-in step uses it; tests stand in with their own. */
export interface Cloudflare {
  /** The accounts wrangler's login reaches; undefined when it isn't signed in. */
  accounts(): Promise<readonly Account[] | undefined>;
  /** Signs wrangler in, in the browser; false when that didn't work. */
  login(): Promise<boolean>;
  /** Deploys the Worker under this name with these settings, to its workers.dev address. */
  deploy(account: string, name: string, vars: Readonly<Record<string, string>>): Promise<Deployed>;
  /** Stores a Worker secret, the value on stdin; false when wrangler couldn't. */
  putSecret(account: string, name: string, secret: string, value: string): Promise<boolean>;
}

/**
 * Why wrangler can't run on this Node, or undefined when it can. Its engines field asks for 22.19 or later, and it
 * needs Node's zstd support, which 23 has only from 23.8.
 */
export function nodeProblem(version: string): string | undefined {
  const [major = 0, minor = 0] = version.replace(/^v/, "").split(".").map(Number);
  if ((major === 22 && minor >= 19) || (major === 23 && minor >= 8) || major >= 24) return undefined;
  return `Deploying the sign-in Worker runs Cloudflare's wrangler, which needs Node 22.19 or later (23.8 or later on 23); this is Node ${version.replace(/^v/, "")}.`;
}

/**
 * How to start wrangler: through the npm that started this command (`npm create` sets npm_execpath), else `npx` on
 * macOS and Linux. On Windows npx is a .cmd file, which can't start without a shell, so there it needs npm's own script:
 * undefined when it isn't there.
 */
export function wranglerCommand(
  args: readonly string[],
  platform: NodeJS.Platform,
  npmExecPath: string | undefined,
  nodePath: string,
): [string, string[]] | undefined {
  const exec = ["--yes", `--package=wrangler@${WRANGLER_VERSION}`, "--", "wrangler", ...args];
  if (npmExecPath !== undefined && basename(npmExecPath) === "npm-cli.js")
    return [nodePath, [npmExecPath, "exec", ...exec]];
  if (platform === "win32") return undefined;
  return ["npx", exec];
}

/** The Worker's name: one per Tallied repo, as a workers.dev address takes it (lowercase letters, digits, hyphens). */
export function workerName(repoName: string): string {
  const slug = repoName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `tallied-sign-in${slug === "" ? "" : `-${slug}`}`.slice(0, 63).replace(/-+$/, "");
}

/** The accounts in `wrangler whoami --json`'s answer, or undefined when it isn't one. */
export function parseAccounts(stdout: string): Account[] | undefined {
  let answer: unknown;
  try {
    answer = JSON.parse(stdout);
  } catch {
    return undefined;
  }
  if (typeof answer !== "object" || answer === null || !("accounts" in answer)) return undefined;
  const { accounts } = answer;
  if (!Array.isArray(accounts)) return undefined;
  const found: Account[] = [];
  for (const account of accounts) {
    const id: unknown = account?.id;
    const name: unknown = account?.name;
    if (typeof id === "string" && /^[0-9a-f]{32}$/.test(id))
      found.push({ id, name: typeof name === "string" ? name : id });
  }
  return found;
}

/** The workers.dev address `wrangler deploy` printed for this Worker, or undefined when it printed none. */
export function deployedUrl(output: string, name: string): string | undefined {
  const escaped = name.replaceAll("-", "\\-");
  return new RegExp(`https://${escaped}\\.[a-z0-9-]{1,63}\\.workers\\.dev(?![\\w.-])`).exec(output)?.[0];
}

/** The Worker's wrangler config: the source beside it, its workers.dev address on, preview addresses off. */
export function workerConfig(name: string, vars: Readonly<Record<string, string>>): string {
  return `${JSON.stringify(
    {
      name,
      main: "worker.ts",
      compatibility_date: COMPATIBILITY_DATE,
      workers_dev: true,
      preview_urls: false,
      vars,
    },
    null,
    2,
  )}\n`;
}

/** The last lines of what wrangler printed, to show when it fails: it prints no secrets, since it's never given any as text. */
export function tail(ran: Ran, lines = 8): string {
  return `${ran.stdout}\n${ran.stderr}`.trim().split("\n").slice(-lines).join("\n");
}

/** Runs wrangler with the terminal, for `wrangler login`: it prints the sign-in address and opens the browser. */
function runInTerminal(program: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(program, args, { stdio: "inherit", cwd, env, timeout: WRANGLER_TIMEOUT_MS });
    child.on("error", () => resolve(NOT_STARTED));
    child.on("close", (code) => resolve(code ?? 1));
  });
}

/** Cloudflare through the real wrangler, with the Worker's source as the command carries it. */
export function realCloudflare(workerSource: string): Cloudflare {
  const command = (args: readonly string[]) =>
    wranglerCommand(args, process.platform, process.env.npm_execpath, process.execPath);
  const env = (account?: string): NodeJS.ProcessEnv => ({
    ...process.env,
    WRANGLER_SEND_METRICS: "false",
    WRANGLER_HIDE_BANNER: "true",
    ...(account === undefined ? {} : { CLOUDFLARE_ACCOUNT_ID: account }),
  });
  /** Runs wrangler in a new private folder holding `files`, then removes it. */
  async function wrangler(
    args: readonly string[],
    options: { account?: string; files?: Record<string, string>; input?: string; terminal?: boolean } = {},
  ): Promise<Ran> {
    const started = command(args);
    if (started === undefined)
      return {
        code: NOT_STARTED,
        stdout: "",
        stderr: "On Windows, run this through `npm create tallied` so it can start wrangler.",
      };
    const dir = await mkdtemp(join(tmpdir(), "tallied-sign-in-"));
    try {
      for (const [file, text] of Object.entries(options.files ?? {})) await writeFile(join(dir, file), text);
      if (options.terminal === true) {
        const code = await runInTerminal(started[0], started[1], dir, env(options.account));
        return { code, stdout: "", stderr: "" };
      }
      return await run(started[0], started[1], options.input, WRANGLER_TIMEOUT_MS, {
        cwd: dir,
        env: env(options.account),
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  return {
    async accounts() {
      const ran = await wrangler(["whoami", "--json"]);
      return ran.code === 0 ? parseAccounts(ran.stdout) : undefined;
    },
    async login() {
      return (await wrangler(["login"], { terminal: true })).code === 0;
    },
    async deploy(account, name, vars) {
      const ran = await wrangler(["deploy"], {
        account,
        files: { "worker.ts": workerSource, "wrangler.json": workerConfig(name, vars) },
      });
      const url = ran.code === 0 ? deployedUrl(ran.stdout, name) : undefined;
      if (url !== undefined) return { url };
      return {
        problem:
          ran.code === 0
            ? "wrangler deployed the Worker but didn't print its workers.dev address."
            : `wrangler couldn't deploy the Worker (exit ${ran.code}):\n${tail(ran)}`,
      };
    },
    async putSecret(account, name, secret, value) {
      return (await wrangler(["secret", "put", secret, "--name", name], { account, input: value })).code === 0;
    },
  };
}
