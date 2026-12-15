// `npm create tallied`: asks for the repo's name and the time zone, then runs the setup's steps (steps.ts).
//
//   npm create tallied [name] -- [--timezone <zone>] [--yes]
//
// (npm keeps options before `--` for itself.) A name given on the command line isn't asked for; --yes takes the
// defaults for anything not given, as does a run with no terminal to ask in. --timezone=<zone> works too. Making the
// run App needs a terminal to confirm in and a browser, --yes or not; with no terminal that step is left, and the last
// lines say where the guide carries on.

import { createInterface } from "node:readline/promises";
import type { Ask, Key } from "./app-manifest.ts";
import { WORKER_SOURCE, WRANGLER_LOCK, WRANGLER_PACKAGE } from "./carried.ts";
import { SetupError } from "./errors.ts";
import type { FirstRunIo } from "./first-run.ts";
import { type Answer, type Api, ghApi, type Method, run } from "./github.ts";
import { CARDS_STEP, FIRST_RUN, INSTALL_STEP, NEXT_STEP } from "./guide.ts";
import { manifestPage } from "./manifest-page.ts";
import type { RunAppIo } from "./run-app.ts";
import type { SignInIo } from "./sign-in.ts";
import { setUp } from "./steps.ts";
import { question, type Say, type StartStatus, terminal } from "./ui.ts";
import { colourOn, realCloudflare } from "./wrangler.ts";

export interface Options {
  readonly name?: string;
  readonly timezone?: string;
  readonly yes: boolean;
}

export type Parsed =
  | { readonly ok: true; readonly options: Options }
  | { readonly ok: false; readonly problem: string };

export const DEFAULT_NAME = "stats";

export function parseArgs(args: readonly string[]): Parsed {
  let name: string | undefined;
  let timezone: string | undefined;
  let yes = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (arg === "--yes" || arg === "-y") yes = true;
    else if (arg === "--timezone" || arg.startsWith("--timezone=")) {
      timezone = arg === "--timezone" ? args[++i] : arg.slice("--timezone=".length);
      if (timezone === undefined || timezone === "")
        return { ok: false, problem: "--timezone needs a zone, such as Europe/Berlin." };
    } else if (arg.startsWith("-")) return { ok: false, problem: `Unknown option ${arg}.` };
    else if (name === undefined) name = arg;
    else return { ok: false, problem: `One repo name only: got ${name} and ${arg}.` };
  }
  return {
    ok: true,
    options: { ...(name === undefined ? {} : { name }), ...(timezone === undefined ? {} : { timezone }), yes },
  };
}

/** Why a repo name won't do, or undefined when it's one GitHub takes. */
export function nameProblem(name: string): string | undefined {
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(name)) return "Use letters, digits, '.', '-' and '_' only, up to 100 characters.";
  if (name === "." || name === "..") return "That name isn't allowed on GitHub.";
  return undefined;
}

/** Whether a time zone is one this computer's Intl knows, which is the IANA list. */
export function isTimezone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone !== "";
  } catch {
    return false;
  }
}

export interface Io {
  /** Asks a question and returns the answer, or undefined when there's no terminal to ask in. */
  readonly ask: Ask;
  readonly say: Say;
  readonly api: Api;
  readonly localZone: () => string;
  /** Whether gh is installed. */
  readonly hasGh: () => Promise<boolean>;
  /** What creating the run App needs beyond the API (run-app.ts); left out, the run App is left for by hand. */
  readonly runApp?: Omit<RunAppIo, "api" | "say" | "ask">;
  /** What setting up sign-in needs beyond the API (sign-in.ts); left out, sign-in is left for later. */
  readonly signIn?: Omit<SignInIo, "api" | "say" | "ask">;
  /** What the first run needs beyond the API (first-run.ts); left out, the first run is left for by hand. */
  readonly firstRun?: Omit<FirstRunIo, "api" | "say" | "ask">;
}

/** Runs the command; the exit code is 0 when set up, 1 when not. */
export async function main(args: readonly string[], io: Io): Promise<number> {
  const parsed = parseArgs(args);
  if (!parsed.ok) {
    io.say(parsed.problem, "fail");
    return 1;
  }
  const { options } = parsed;
  if (!(await io.hasGh())) {
    io.say(
      "Tallied sets up through GitHub's CLI, gh. Install it (https://cli.github.com), run `gh auth login`, then run this again.",
      "fail",
    );
    return 1;
  }
  io.say("Tallied · sets up a repo in your GitHub account that publishes your stats every day", "title");
  const name = await choose(io, options, options.name, `Repo name (${DEFAULT_NAME}): `, DEFAULT_NAME, nameProblem);
  if (name === undefined) return 1;
  const local = io.localZone();
  const zone = await choose(io, options, options.timezone, `Time zone for counting days (${local}): `, local, (z) =>
    isTimezone(z)
      ? undefined
      : "That isn't a time zone this computer knows, such as Europe/Berlin or America/New_York.",
  );
  if (zone === undefined) return 1;
  try {
    const done = await setUp({
      api: io.api,
      name,
      timezone: zone,
      say: io.say,
      ...(io.runApp === undefined ? {} : { runApp: io.runApp }),
      ...(io.signIn === undefined ? {} : { signIn: { ...io.signIn, ask: io.ask } }),
      ...(io.firstRun === undefined ? {} : { firstRun: { ...io.firstRun, ask: io.ask } }),
    });
    const ran = done.firstRun === "published";
    io.say(ran ? "Done" : "Done so far", "step");
    io.say(`${done.repo} publishes your stats every day: ${done.site}`, "ok");
    const [left, next] = ran
      ? [undefined, CARDS_STEP]
      : done.runApp === "installed"
        ? ["the first run and its approval", FIRST_RUN]
        : done.runApp === "stored"
          ? ["installing the run App if you haven't, then the first run and its approval", INSTALL_STEP]
          : ["the run App, its key, the first run and its approval", NEXT_STEP];
    if (done.signIn === "declined" || done.signIn === "skipped")
      io.say("Sign-in isn't set up, so Settings stays read-only: running this again offers it.", "note");
    else if (done.signIn !== "left")
      io.say("Your dashboard's Settings offers Sign in once a run has published it.", "ok");
    if (!ran)
      io.say(
        "Until the first run is set up, the daily run fails, and so does the freshness alarm, which emails you.",
        "warn",
      );
    io.say(`Still by hand for now: ${left === undefined ? "" : `${left}, then `}the cards on your profile.`);
    io.say(`Carry on from Tallied's setup guide, ${next.title}: ${next.url}`);
    return 0;
  } catch (error) {
    if (!(error instanceof SetupError)) throw error;
    io.say(error.message, "fail");
    if (error.retry)
      io.say("Nothing done so far is undone; once that's fixed, running this again carries on from there.", "note");
    return 1;
  }
}

/** A value from the command line, else from asking (the default when the answer is blank), checked either way. */
async function choose(
  io: Io,
  options: Options,
  given: string | undefined,
  question: string,
  fallback: string,
  problem: (value: string) => string | undefined,
): Promise<string | undefined> {
  for (;;) {
    let value = given;
    if (value === undefined) {
      const answer = options.yes ? undefined : await io.ask(question);
      value = answer === undefined || answer.trim() === "" ? fallback : answer.trim();
    }
    const wrong = problem(value);
    if (wrong === undefined) return value;
    io.say(wrong, "warn");
    if (given !== undefined || options.yes) return undefined;
  }
}

/** The real terminal and GitHub. */
export function realIo(): Io {
  const colour = colourOn(process.stdout.isTTY, process.env);
  const screen = terminal({
    write: (text) => process.stdout.write(text),
    isTTY: process.stdout.isTTY === true,
    colour,
    columns: () => process.stdout.columns || 80,
  });
  const status: StartStatus = screen.status;
  const key: Key = (signal) => readKey(signal);
  const isTerminal = process.stdin.isTTY === true;
  return {
    async ask(text, signal) {
      if (!process.stdin.isTTY) return undefined;
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        return await rl.question(question(text, colour), signal === undefined ? {} : { signal });
      } finally {
        rl.close();
      }
    },
    say: screen.say,
    api: ghApi(),
    localZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    hasGh: async () => (await run("gh", ["--version"])).code === 0,
    runApp: {
      terminal: isTerminal,
      key,
      status,
      open: openInBrowser,
      page: manifestPage(),
      // The value goes to gh on stdin, never as an argument, so it isn't in the process list.
      setSecret: async (repo, environment, name, value) =>
        (await run("gh", ["secret", "set", name, "--env", environment, "--repo", repo], value)).code === 0,
      appApi: appRequest,
      now: () => new Date(),
      wait,
    },
    firstRun: {
      wait,
      status,
      now: () => new Date(),
      fetchSite: async (url) => {
        const reply = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
        if (!staysOnSite(url, reply.url)) {
          await reply.body?.cancel();
          throw new Error("redirected off the site");
        }
        return { status: reply.status, text: await reply.text() };
      },
    },
    signIn: {
      key,
      status,
      open: openInBrowser,
      page: manifestPage(),
      cloudflare: realCloudflare({
        workerSource: WORKER_SOURCE,
        wranglerPackage: WRANGLER_PACKAGE,
        wranglerLock: WRANGLER_LOCK,
      }),
      appApi: appRequest,
      fetchWorker: async (url) => {
        const reply = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
        return { status: reply.status, location: reply.headers.get("location") };
      },
      nodeVersion: process.version,
      now: () => new Date(),
      wait,
    },
  };
}

/** What a key read in raw mode means: Enter checks, s skips, Ctrl-C stops the command, anything else is ignored. */
export function keyMeaning(data: string): "check" | "skip" | "interrupt" | undefined {
  if (data === "\u0003") return "interrupt";
  if (data === "\r" || data === "\n") return "check";
  if (data === "s" || data === "S") return "skip";
  return undefined;
}

/**
 * One key from the terminal, unechoed (raw mode), so a status line above it isn't disturbed. Ctrl-C still stops the
 * command, as raw mode would otherwise swallow it. Undefined without a terminal, or once the signal stops it.
 */
function readKey(signal: AbortSignal): Promise<"check" | "skip" | undefined> {
  const input = process.stdin;
  if (!input.isTTY || signal.aborted) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const finish = (answer: "check" | "skip" | undefined) => {
      input.removeListener("data", onData);
      signal.removeEventListener("abort", onAbort);
      input.setRawMode(false);
      input.pause();
      resolve(answer);
    };
    const onData = (data: Buffer) => {
      const meaning = keyMeaning(data.toString("utf8"));
      if (meaning === "interrupt") {
        finish(undefined);
        process.kill(process.pid, "SIGINT");
      } else if (meaning !== undefined) finish(meaning);
    };
    const onAbort = () => finish(undefined);
    signal.addEventListener("abort", onAbort, { once: true });
    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

/**
 * Whether an answer for `asked` that ended at `landed` (empty when it wasn't redirected) can be used: only from the
 * same host, over HTTPS, as the run's own read of the site refuses anything else.
 */
export function staysOnSite(asked: string, landed: string): boolean {
  const from = new URL(asked);
  const to = new URL(landed === "" ? asked : landed);
  return to.protocol === "https:" && from.protocol === "https:" && to.host === from.host;
}

/** Waits, ending early when the signal is aborted. */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted === true) return resolve();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

/**
 * The command that opens a page in the default browser on this platform, with the address as one argument so no shell
 * parses it; undefined for an address the command never opens (only https:// and the page on 127.0.0.1).
 */
export function browserCommand(url: string, platform: NodeJS.Platform): [string, string[]] | undefined {
  if (!url.startsWith("https://") && !url.startsWith("http://127.0.0.1:")) return undefined;
  if (platform === "darwin") return ["open", [url]];
  if (platform === "win32") return ["rundll32", ["url.dll,FileProtocolHandler", url]];
  return ["xdg-open", [url]];
}

/** Opens a page in the default browser, best effort: the address is printed too. */
async function openInBrowser(url: string): Promise<void> {
  const command = browserCommand(url, process.platform);
  if (command !== undefined) await run(...command);
}

/**
 * A request to GitHub's API as the App or an installation of it, with a token Tallied made; never through gh, which
 * would send its own login.
 */
async function appRequest(token: string, method: Method, path: string, body?: unknown): Promise<Answer> {
  const response = await fetch(`https://api.github.com/${path}`, {
    method,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
  let answer: unknown;
  try {
    answer = await response.json();
  } catch {
    answer = undefined;
  }
  return { status: response.status, headers: new Map(), body: answer };
}
