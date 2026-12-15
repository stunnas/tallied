// Cloudflare, through its CLI, wrangler: signing in, and deploying the sign-in Worker (packages/worker) with its
// settings and secrets. wrangler isn't a dependency of this package. The bundle carries a small npm project that pins it
// (packages/create-tallied/wrangler: one exact version, its whole tree locked with integrity hashes, Dependabot keeping
// it current), and only when someone sets up sign-in is it installed, with `npm ci --ignore-scripts` into a new private
// folder that's removed at the end, so no install script runs and a setup without sign-in downloads nothing.
//
// One package in that tree is overridden: wrangler 4.169.1's miniflare asks for ws 8.21.0 exactly, which has a memory
// exhaustion advisory (unbounded automatic pongs, fixed in 8.23.0), and every wrangler whose miniflare has the fix was
// under two weeks old. The override, "ws@8.21.0": "8.23.1", replaces only that exact request, so it does nothing once a
// newer wrangler asks for another ws; a test then fails, saying to remove it.
//
// Each run of wrangler starts in another new private folder holding only the Worker's source and its config, so no
// .env or wrangler config from wherever the command was started can change what it does. npm and wrangler get only the
// environment variables in PASSED_ON (paths, temp folders, locale, proxies, CA certificates; wranglerEnv): never a
// GitHub or Cloudflare token. Secrets go to
// wrangler on stdin, never as an argument or in a file. wrangler's telemetry is off. Its login, made with
// `wrangler login` in the browser and asking only the scopes deploying needs (LOGIN_SCOPES), is wrangler's: it keeps it
// in its own config folder until `wrangler logout`.

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { NOT_STARTED, type Ran, run } from "./github.ts";

/** The Workers runtime date the Worker is deployed for. */
export const COMPATIBILITY_DATE = "2026-12-01";

/** How long installing wrangler, or one wrangler call, may take. */
export const WRANGLER_TIMEOUT_MS = 10 * 60_000;

/**
 * The Cloudflare permissions `wrangler login` asks for: reading the account and user (to list the accounts) and
 * writing Workers scripts (deploy, secrets and the workers.dev address). wrangler adds offline_access itself.
 */
export const LOGIN_SCOPES = ["account:read", "user:read", "workers:write", "workers_scripts:write"] as const;

/** The environment variables npm and wrangler may see, by name, as this process has them. */
const PASSED_ON = [
  "PATH",
  "Path",
  "HOME",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "XDG_CONFIG_HOME",
  "TMPDIR",
  "TMP",
  "TEMP",
  "SystemRoot",
  "SYSTEMROOT",
  "ComSpec",
  "LANG",
  "TERM",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "no_proxy",
  "NODE_EXTRA_CA_CERTS",
];

export interface Account {
  readonly id: string;
  readonly name: string;
}

/** What asking for the accounts gave: them, a login that isn't there, or why wrangler couldn't say. */
export type Accounts =
  | { readonly accounts: readonly Account[] }
  | { readonly signedOut: true }
  | { readonly problem: string };

/**
 * What a deploy gave: the Worker's address, or why there's none; `noSubdomain` when the account has no workers.dev
 * subdomain yet, which wrangler registers only when it can ask in a terminal.
 */
export type Deployed = { readonly url: string } | { readonly problem: string; readonly noSubdomain?: true };

/** Whether wrangler's output says the account has no workers.dev subdomain to deploy to. */
export function saysNoSubdomain(output: string): boolean {
  return /register a workers\.dev subdomain/i.test(output);
}

/** Cloudflare as the sign-in step uses it; tests stand in with their own. */
export interface Cloudflare {
  accounts(): Promise<Accounts>;
  /** Signs wrangler in, in the browser; false when that didn't finish. */
  login(): Promise<boolean>;
  /** Deploys the Worker under this name with these settings, to its workers.dev address. */
  deploy(account: string, name: string, vars: Readonly<Record<string, string>>): Promise<Deployed>;
  /**
   * Deploys with the terminal, so wrangler can ask for the account's workers.dev subdomain and register it; true when
   * that deploy went through.
   */
  deployInTerminal(account: string, name: string, vars: Readonly<Record<string, string>>): Promise<boolean>;
  /** Stores a Worker secret, the value on stdin; false when wrangler couldn't. */
  putSecret(account: string, name: string, secret: string, value: string): Promise<boolean>;
  /** Removes the installed wrangler; harmless when there's none. */
  close(): Promise<void>;
}

/** The wrangler version the carried package.json pins; throws unless it's one exact version, checked before installing. */
export function pinnedVersion(packageJson: string): string {
  const version: unknown = JSON.parse(packageJson)?.dependencies?.wrangler;
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version))
    throw new Error("The carried wrangler package.json doesn't pin one exact version.");
  return version;
}

/** Why the pinned wrangler can't run on this Node, or undefined when it can: its engines field asks for 22.12 or later. */
export function nodeProblem(version: string): string | undefined {
  const [major = 0, minor = 0] = version.replace(/^v/, "").split(".").map(Number);
  if ((major === 22 && minor >= 12) || major > 22) return undefined;
  return `Deploying the sign-in Worker runs Cloudflare's wrangler, which needs Node 22.12 or later; this is Node ${version.replace(/^v/, "") || "unknown"}.`;
}

/**
 * How to start npm: through the npm that started this command (`npm create` sets npm_execpath), else `npm` on macOS and
 * Linux. On Windows npm is a .cmd file, which can't start without a shell, so there it needs npm's own script:
 * undefined when it isn't there.
 */
export function npmCommand(
  args: readonly string[],
  platform: NodeJS.Platform,
  npmExecPath: string | undefined,
  nodePath: string,
): [string, string[]] | undefined {
  if (npmExecPath !== undefined && basename(npmExecPath) === "npm-cli.js") return [nodePath, [npmExecPath, ...args]];
  if (platform === "win32") return undefined;
  return ["npm", [...args]];
}

/**
 * The environment npm and wrangler get: only PASSED_ON from this one, with wrangler's telemetry and banner off, and its
 * colour on only when it can be shown (colour).
 */
export function wranglerEnv(from: NodeJS.ProcessEnv, account?: string, colour = false): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const name of PASSED_ON) if (from[name] !== undefined) env[name] = from[name];
  env.WRANGLER_SEND_METRICS = "false";
  env.WRANGLER_HIDE_BANNER = "true";
  env.FORCE_COLOR = colour ? "1" : "0";
  if (account !== undefined) env.CLOUDFLARE_ACCOUNT_ID = account;
  return env;
}

/** The Worker's name: one per Tallied repo, as a workers.dev address takes it (lowercase letters, digits, hyphens). */
export function workerName(repoName: string): string {
  const slug = repoName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `tallied-sign-in${slug === "" ? "" : `-${slug}`}`.slice(0, 63).replace(/-+$/, "");
}

/** What `wrangler whoami --json` answered: the accounts, a login that isn't there, or undefined when it's neither. */
export function parseWhoami(
  stdout: string,
): { readonly accounts: Account[] } | { readonly signedOut: true } | undefined {
  let answer: unknown;
  try {
    answer = JSON.parse(stdout);
  } catch {
    return undefined;
  }
  if (typeof answer !== "object" || answer === null) return undefined;
  if ("loggedIn" in answer && answer.loggedIn === false) return { signedOut: true };
  if (!("accounts" in answer) || !Array.isArray(answer.accounts)) return undefined;
  const accounts: Account[] = [];
  for (const account of answer.accounts) {
    const id: unknown = account?.id;
    const name: unknown = account?.name;
    if (typeof id === "string" && /^[0-9a-f]{32}$/.test(id))
      accounts.push({ id, name: typeof name === "string" ? printable(name) : id });
  }
  return { accounts };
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

const ESC = String.fromCharCode(27);

const BEL = String.fromCharCode(7);

/**
 * An ANSI escape sequence, matched whole: an OSC (ESC ] text, ended by BEL or ESC \: window titles, links), a CSI
 * (ESC [ parameters, a final letter: colour, cursor moves, clears) or ESC and one character (such as ESC c, a reset).
 */
const ESCAPE_SEQUENCE = new RegExp(
  `${ESC}(?:\\][^${BEL}${ESC}\\n]*(?:${BEL}|${ESC}\\\\)?|\\[[0-?]*[ -/]*[@-~]|[ -~])`,
  "g",
);

/** A colour or style code (SGR: ESC [ numbers m), which changes how text looks and never where it goes. */
const STYLE = new RegExp(`^${ESC}\\[([0-9;]*)m$`);

/** The SGR numbers kept: reset, bold, dim, italic, underline, blink, reverse, their undoing, and the plain colours. */
function keptStyle(sequence: string): boolean {
  const numbers = STYLE.exec(sequence)?.[1];
  if (numbers === undefined) return false;
  return numbers
    .split(";")
    .map((n) => (n === "" ? 0 : Number(n)))
    .every(
      (n) =>
        n <= 7 ||
        (n >= 22 && n <= 27) ||
        (n >= 30 && n <= 37) ||
        n === 39 ||
        (n >= 40 && n <= 47) ||
        n === 49 ||
        (n >= 90 && n <= 97) ||
        (n >= 100 && n <= 107),
    );
}

/**
 * Whether output can show colour: it goes to a terminal that reads escape codes (not TERM=dumb, such as Emacs' shell),
 * and NO_COLOR isn't set to anything.
 */
export function colourOn(isTTY: boolean | undefined, env: NodeJS.ProcessEnv): boolean {
  return isTTY === true && env.TERM !== "dumb" && (env.NO_COLOR ?? "") === "";
}

/**
 * Text that can't steer the terminal, for printing what wrangler or a Cloudflare account named: escape sequences go
 * whole, their text included (cursor moves, clears, window titles, links and the rest, not leaving "[31m" behind), and
 * any other control character on its own, line breaks kept. With `colour`, colour and style codes stay (not hidden
 * text), and the text ends by resetting them.
 */
export function printable(text: string, colour = false): string {
  const control = (code: number) => code < 0x20 || (code >= 0x7f && code <= 0x9f);
  const plain = (part: string) =>
    [...part].filter((char) => char === "\n" || !control(char.codePointAt(0) ?? 0)).join("");
  let result = "";
  let styled = false;
  let last = 0;
  for (const match of text.matchAll(ESCAPE_SEQUENCE)) {
    result += plain(text.slice(last, match.index));
    if (colour && keptStyle(match[0])) {
      result += match[0];
      styled = true;
    }
    last = match.index + match[0].length;
  }
  result += plain(text.slice(last));
  return styled ? `${result}${ESC}[0m` : result;
}

/**
 * The last lines of what a program printed, to show when it fails. Only npm's install and wrangler's deploy and whoami
 * are shown this way, and none of them is given a secret.
 */
export function tail(ran: Ran, lines = 8, colour = false): string {
  return printable(`${ran.stdout}\n${ran.stderr}`.trim().split("\n").slice(-lines).join("\n"), colour);
}

/** Runs a program with the terminal, for `wrangler login`: it prints the sign-in address and opens the browser. */
function runInTerminal(program: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(program, args, { stdio: "inherit", cwd, env, timeout: WRANGLER_TIMEOUT_MS });
    child.on("error", () => resolve(NOT_STARTED));
    child.on("close", (code) => resolve(code ?? 1));
  });
}

/** Where and how the real Cloudflare runs; tests give their own npm. */
export interface WranglerHost {
  readonly nodePath: string;
  /** How to run npm with these arguments, or undefined when it can't start here. */
  readonly npm: (args: readonly string[]) => [string, string[]] | undefined;
  readonly env: NodeJS.ProcessEnv;
  /** Whether what's printed can show colour, as colourOn decides: a terminal, not TERM=dumb, NO_COLOR not set. */
  readonly colour: boolean;
}

/** This process's Node, npm and environment. */
export function thisHost(): WranglerHost {
  return {
    nodePath: process.execPath,
    npm: (args) => npmCommand(args, process.platform, process.env.npm_execpath, process.execPath),
    env: process.env,
    colour: colourOn(process.stdout.isTTY, process.env),
  };
}

/** The files Cloudflare's wrangler is installed from and the Worker it deploys, as the bundle carries them. */
export interface Carried {
  readonly workerSource: string;
  readonly wranglerPackage: string;
  readonly wranglerLock: string;
}

/** Cloudflare through the pinned wrangler, installed on first use. */
export function realCloudflare(carried: Carried, host: WranglerHost = thisHost()): Cloudflare {
  let installed: Promise<{ dir: string; bin: string } | { problem: string }> | undefined;
  let installDir: string | undefined;

  function install() {
    installed ??= (async () => {
      pinnedVersion(carried.wranglerPackage);
      const command = host.npm(["ci", "--ignore-scripts", "--no-audit", "--no-fund"]);
      if (command === undefined)
        return { problem: "On Windows, run this through `npm create tallied`, so it can install wrangler with npm." };
      installDir = await mkdtemp(join(tmpdir(), "tallied-wrangler-"));
      await writeFile(join(installDir, "package.json"), carried.wranglerPackage);
      await writeFile(join(installDir, "package-lock.json"), carried.wranglerLock);
      const ran = await run(command[0], command[1], undefined, WRANGLER_TIMEOUT_MS, {
        cwd: installDir,
        env: wranglerEnv(host.env),
      });
      if (ran.code !== 0)
        return { problem: `npm couldn't install wrangler (exit ${ran.code}):\n${tail(ran, 8, host.colour)}` };
      return { dir: installDir, bin: join(installDir, "node_modules", "wrangler", "bin", "wrangler.js") };
    })();
    return installed;
  }

  /** The deploy folder's files: the Worker and its config, nothing else. */
  const workerFiles = (name: string, vars: Readonly<Record<string, string>>) => ({
    "worker.ts": carried.workerSource,
    "wrangler.json": workerConfig(name, vars),
  });

  /** Runs the installed wrangler in a new private folder holding `files`, then removes that folder. */
  async function wrangler(
    args: readonly string[],
    options: { account?: string; files?: Record<string, string>; input?: string; terminal?: boolean } = {},
  ): Promise<Ran> {
    const ready = await install();
    if ("problem" in ready) return { code: NOT_STARTED, stdout: "", stderr: ready.problem };
    const dir = await mkdtemp(join(tmpdir(), "tallied-sign-in-"));
    try {
      for (const [file, text] of Object.entries(options.files ?? {})) await writeFile(join(dir, file), text);
      const env = wranglerEnv(host.env, options.account, host.colour);
      if (options.terminal === true)
        return { code: await runInTerminal(host.nodePath, [ready.bin, ...args], dir, env), stdout: "", stderr: "" };
      return await run(host.nodePath, [ready.bin, ...args], options.input, WRANGLER_TIMEOUT_MS, { cwd: dir, env });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  return {
    async accounts() {
      const ran = await wrangler(["whoami", "--json"]);
      const answer = parseWhoami(printable(ran.stdout));
      if (answer !== undefined && ("signedOut" in answer || ran.code === 0)) return answer;
      return {
        problem: `wrangler couldn't say which Cloudflare accounts you have (exit ${ran.code}):\n${tail(ran, 8, host.colour)}`,
      };
    },
    async login() {
      return (await wrangler(["login", "--scopes", ...LOGIN_SCOPES], { terminal: true })).code === 0;
    },
    async deploy(account, name, vars) {
      const ran = await wrangler(["deploy"], {
        account,
        files: workerFiles(name, vars),
      });
      // Matched without colour, so styling around or inside the words can't hide them.
      const url = ran.code === 0 ? deployedUrl(printable(ran.stdout), name) : undefined;
      if (url !== undefined) return { url };
      if (ran.code !== 0 && saysNoSubdomain(printable(`${ran.stdout}\n${ran.stderr}`)))
        return { problem: "Your Cloudflare account has no workers.dev subdomain yet.", noSubdomain: true };
      return {
        problem:
          ran.code === 0
            ? "wrangler deployed the Worker but didn't print its workers.dev address."
            : `wrangler couldn't deploy the Worker (exit ${ran.code}):\n${tail(ran, 8, host.colour)}`,
      };
    },
    async deployInTerminal(account, name, vars) {
      const ran = await wrangler(["deploy"], {
        account,
        files: workerFiles(name, vars),
        terminal: true,
      });
      return ran.code === 0;
    },
    async putSecret(account, name, secret, value) {
      return (await wrangler(["secret", "put", secret, "--name", name], { account, input: value })).code === 0;
    },
    async close() {
      if (installDir !== undefined) await rm(installDir, { recursive: true, force: true });
      installed = undefined;
      installDir = undefined;
    },
  };
}
