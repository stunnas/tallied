// `npm create tallied`: asks for the repo's name and the time zone, then runs the setup's steps (steps.ts).
//
//   npm create tallied [name] -- [--timezone <zone>] [--yes]
//
// (npm keeps options before `--` for itself.) A name given on the command line isn't asked for; --yes takes the
// defaults for anything not given, as does a run with no terminal to ask in. --timezone=<zone> works too.

import { createInterface } from "node:readline/promises";
import { type Answer, type Api, ghApi, run } from "./github.ts";
import { manifestPage } from "./manifest-page.ts";
import type { RunAppIo } from "./run-app.ts";
import { SetupError, setUp } from "./steps.ts";
import { FIRST_RUN, NEXT_STEP } from "./template.ts";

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
  readonly ask: (question: string) => Promise<string | undefined>;
  readonly say: (line: string) => void;
  readonly api: Api;
  readonly localZone: () => string;
  /** Whether gh is installed. */
  readonly hasGh: () => Promise<boolean>;
  /** What creating the run App needs beyond the API (run-app.ts); left out, the run App is left for by hand. */
  readonly runApp?: Omit<RunAppIo, "api" | "say" | "ask">;
}

/** Runs the command; the exit code is 0 when set up, 1 when not. */
export async function main(args: readonly string[], io: Io): Promise<number> {
  const parsed = parseArgs(args);
  if (!parsed.ok) {
    io.say(parsed.problem);
    return 1;
  }
  const { options } = parsed;
  if (!(await io.hasGh())) {
    io.say(
      "Tallied sets up through GitHub's CLI, gh. Install it (https://cli.github.com), run `gh auth login`, then run this again.",
    );
    return 1;
  }
  io.say("Tallied: sets up a repo in your GitHub account that publishes your stats every day.");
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
      ...(io.runApp === undefined ? {} : { runApp: { ...io.runApp, ask: io.ask } }),
    });
    io.say("");
    io.say(`Done so far: ${done.repo}, which will publish to ${done.site}.`);
    const next = done.runApp ? FIRST_RUN : NEXT_STEP;
    io.say(
      done.runApp
        ? "Still by hand for now: the first run and its approval, then the cards on your profile."
        : "Still by hand for now: the run App, its key, the first run and its approval, then the cards on your profile.",
    );
    io.say(`Carry on from Tallied's setup guide, ${next.title}: ${next.url}`);
    io.say("Until the first run is set up, the daily run fails, and so does the freshness alarm, which emails you.");
    return 0;
  } catch (error) {
    if (!(error instanceof SetupError)) throw error;
    io.say(error.message);
    if (error.retry)
      io.say("Nothing done so far is undone; once that's fixed, running this again carries on from there.");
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
    io.say(wrong);
    if (given !== undefined || options.yes) return undefined;
  }
}

/** The real terminal and GitHub. */
export function realIo(): Io {
  return {
    async ask(question) {
      if (!process.stdin.isTTY) return undefined;
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        return await rl.question(question);
      } finally {
        rl.close();
      }
    },
    say: (line) => process.stdout.write(`${line}\n`),
    api: ghApi(),
    localZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    hasGh: async () => (await run("gh", ["--version"])).code === 0,
    runApp: {
      open: openInBrowser,
      page: manifestPage(),
      // The value goes to gh on stdin, never as an argument, so it isn't in the process list.
      setSecret: async (repo, environment, name, value) =>
        (await run("gh", ["secret", "set", name, "--env", environment, "--repo", repo], value)).code === 0,
      appApi: appRequest,
      now: () => new Date(),
    },
  };
}

/** Opens a page in the default browser, best effort: the address is printed too. No shell parses it. */
async function openInBrowser(url: string): Promise<void> {
  if (!url.startsWith("https://") && !url.startsWith("http://127.0.0.1:")) return;
  if (process.platform === "darwin") await run("open", [url]);
  else if (process.platform === "win32") await run("rundll32", ["url.dll,FileProtocolHandler", url]);
  else await run("xdg-open", [url]);
}

/** A request to GitHub's API as the App, with a token it signed; never through gh, which would send its own login. */
async function appRequest(jwt: string, path: string): Promise<Answer> {
  const response = await fetch(`https://api.github.com/${path}`, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${jwt}`,
      "x-github-api-version": "2022-11-28",
    },
    signal: AbortSignal.timeout(30_000),
  });
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  return { status: response.status, headers: new Map(), body };
}
