// GitHub's App manifest flow, which makes both of Tallied's Apps: the run App (run-app.ts) and the sign-in App
// (sign-in.ts). A page served on this computer only (manifest-page.ts) sends GitHub the App's settings, the person
// confirms in their browser, and GitHub sends a one-time code back to that page, which the command swaps for the App's
// details. Before the caller keeps anything from the answer, it must be an App owned by the person running this, with
// exactly the permissions asked for, so a code someone else got to the page can't put their App here.
//
// GitHub's answer carries the App's private key, client secret and webhook secret. They stay in this process's memory:
// nothing here prints them or writes them anywhere, and each caller keeps only what it needs.

import { createSign, randomBytes } from "node:crypto";
import { SetupError } from "./errors.ts";
import { type Answer, type Api, field, type Method, reason } from "./github.ts";

/** The shape of a code GitHub gives back in the manifest flow: checked where it arrives and again before it's used. */
export const CODE_SHAPE = /^[\w-]{1,100}$/;

/** The page on this computer that starts the flow and receives GitHub's code. */
export interface ManifestPage {
  /**
   * Serves the page; `manifest` builds the manifest from the page's own callback address, known once it's listening.
   * Resolves with the page's address and, later, the code GitHub sends back with this state.
   */
  start(
    state: string,
    manifest: (redirectUrl: string) => Record<string, unknown>,
  ): Promise<{ readonly url: string; readonly code: Promise<string>; close(): void }>;
}

/** A request to GitHub's API with a token Tallied made for the App (never gh's own login). May reject. */
export type AppApi = (token: string, method: Method, path: string, body?: unknown) => Promise<Answer>;

/** What the manifest flow reaches outside the process. */
export interface AppFlowIo {
  readonly api: Api;
  readonly say: (line: string) => void;
  /** Opens a page in the browser, best effort (the address is printed too). */
  readonly open: (url: string) => Promise<void>;
  readonly page: ManifestPage;
}

/** Which App is being made, as the messages name it, and what it must come back with. */
export interface AppSpec {
  /** Such as "run App". */
  readonly label: string;
  readonly permissions: Readonly<Record<string, string>>;
  /** How the messages describe those permissions, such as "read-only permissions". */
  readonly permissionsText: string;
  readonly manifest: (redirectUrl: string) => Record<string, unknown>;
}

/** The App GitHub made, checked. */
export interface MadeApp {
  readonly clientId: string;
  /** Undefined when GitHub's answer had none; the sign-in App's caller requires one. */
  readonly clientSecret: string | undefined;
  readonly pem: string;
  readonly slug: string;
  /** The App's settings page on GitHub, where it's deleted or given a new key. */
  readonly settings: string;
  /** Where it's installed from. */
  readonly install: string;
}

/** Makes an App through the manifest flow and returns its details once they've passed the checks. */
export async function createApp(io: AppFlowIo, owner: string, spec: AppSpec): Promise<MadeApp> {
  const state = randomBytes(24).toString("hex");
  const page = await io.page.start(state, spec.manifest);
  let code: string;
  try {
    io.say(`If your browser doesn't open, go to ${page.url}`);
    await io.open(page.url);
    code = await page.code.catch((error: unknown) => {
      throw new SetupError(
        error instanceof Error && error.message === "timed out"
          ? `The ${spec.label} wasn't confirmed in the browser in time: run this again to start over.`
          : "The page on this computer stopped before GitHub sent the code back: run this again to start over.",
      );
    });
  } finally {
    // The page is done once the code is in: nothing more should reach it.
    page.close();
  }
  if (!CODE_SHAPE.test(code)) throw new SetupError("The code GitHub sent back wasn't one it gives.");
  const made = await io.api("POST", `app-manifests/${code}/conversions`);
  if (made.status !== 201) throw new SetupError(`GitHub didn't create the ${spec.label} (${reason(made)}).`);
  return madeApp(made.body, owner, spec);
}

/** The App's details from GitHub's answer, checked: this person's App, with exactly the permissions asked for. */
function madeApp(body: unknown, owner: string, spec: AppSpec): MadeApp {
  const clientId = field(body, "client_id");
  const clientSecret = field(body, "client_secret");
  const pem = field(body, "pem");
  const slug = field(body, "slug");
  const page = field(body, "html_url");
  if (
    typeof clientId !== "string" ||
    !/^[\w.-]{1,100}$/.test(clientId) ||
    typeof pem !== "string" ||
    typeof slug !== "string" ||
    !/^[a-z0-9-]{1,100}$/.test(slug) ||
    page !== `https://github.com/apps/${slug}`
  )
    throw new SetupError(
      `GitHub's answer for the new ${spec.label} was missing its details: nothing was stored. If it made the App anyway, delete it from your GitHub Apps (https://github.com/settings/apps), then run this again.`,
    );
  const appOwner = field(field(body, "owner"), "login");
  if (typeof appOwner !== "string" || appOwner.toLowerCase() !== owner.toLowerCase())
    throw new SetupError(
      `The App GitHub sent back isn't owned by ${owner}: nothing was stored. Delete it from your GitHub Apps if you don't know it, then run this again.`,
      false,
    );
  // The App's settings, where it's deleted or given a new key: its public page (html_url) has neither.
  const settings = `https://github.com/settings/apps/${slug}`;
  const permissions = field(body, "permissions");
  const granted = typeof permissions === "object" && permissions !== null ? Object.entries(permissions) : [];
  const asked = Object.entries(spec.permissions);
  if (granted.length !== asked.length || asked.some(([name, level]) => field(permissions, name) !== level))
    throw new SetupError(
      `The App GitHub sent back doesn't have exactly the ${spec.permissionsText} asked for: nothing was stored. Delete it in its settings (${settings}/advanced), then run this again.`,
      false,
    );
  return {
    clientId,
    clientSecret: typeof clientSecret === "string" && clientSecret !== "" ? clientSecret : undefined,
    pem,
    slug,
    settings,
    install: `https://github.com/apps/${slug}/installations/new`,
  };
}

/** A JSON Web Token the App signs with its key, as GitHub's App authentication takes it: valid ten minutes at most. */
export function appJwt(clientId: string, pem: string, now: Date): string {
  const seconds = Math.floor(now.getTime() / 1000);
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iat: seconds - 60, exp: seconds + 540, iss: clientId })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(pem).toString("base64url");
  return `${unsigned}.${signature}`;
}

/** How a step has its App installed: what it says, and how it checks. */
export interface InstallSpec {
  /** The App's install page. */
  readonly url: string;
  /** What to pick there, said before the page opens. */
  readonly intro: string;
  /** Undefined once it's installed as it should be, else what's wrong. Rejects when it can't tell. */
  readonly check: () => Promise<string | undefined>;
  /** Said once the check passes. */
  readonly done: string;
  /** Said when the person moves on without a passing check. */
  readonly reminder: string;
}

/** Asks in the terminal and waits; undefined when there's no terminal. The signal stops the question. */
export type Ask = (question: string, signal?: AbortSignal) => Promise<string | undefined>;

/** Waits; the signal ends the wait early, and at once when it's already aborted. */
export type Wait = (ms: number, signal?: AbortSignal) => Promise<void>;

/** How often the install is checked while waiting, and for how long. */
export const INSTALL_POLL_MS = 5_000;
export const INSTALL_POLL_TRIES = 180;

/**
 * Opens the App's install page, then checks every INSTALL_POLL_MS, INSTALL_POLL_TRIES times (about 15 minutes, more when
 * GitHub is slow), until it's installed as it should be, so nothing needs pressing once it is. Enter checks at once and
 * `skip` moves on. A problem the check finds is said when it changes, from the second check on: the first comes before
 * the person can have installed anything.
 */
export async function awaitInstall(
  io: AppFlowIo & { readonly ask: Ask; readonly wait: Wait },
  spec: InstallSpec,
): Promise<boolean> {
  io.say(spec.intro);
  io.say(`If your browser doesn't open, go to ${spec.url}`);
  await io.open(spec.url);
  io.say("Waiting for it to be installed, checking every few seconds: press Enter to check now, or type skip.");
  const done = new AbortController();
  let nudge = new AbortController();
  let skipped = false;
  const typing = (async () => {
    for (;;) {
      const answer = await io.ask("", done.signal).catch(() => undefined);
      if (done.signal.aborted) return;
      if (answer === undefined || answer.trim().toLowerCase() === "skip") skipped = true;
      nudge.abort();
      if (skipped) return;
    }
  })();
  let installed = false;
  let said: string | undefined;
  try {
    for (let tries = 0; tries < INSTALL_POLL_TRIES && !skipped; tries++) {
      let problem: string | undefined;
      try {
        problem = await spec.check();
      } catch {
        io.say("Where it's installed couldn't be checked from here.");
        break;
      }
      if (problem === undefined) {
        installed = true;
        break;
      }
      if (tries > 0) {
        if (problem !== said) io.say(problem);
        said = problem;
      }
      if (skipped) break;
      // Enter pressed during the check already asked for the next one: no pause then.
      if (!nudge.signal.aborted) await io.wait(INSTALL_POLL_MS, nudge.signal);
      nudge = new AbortController();
    }
  } finally {
    done.abort();
    await typing;
  }
  io.say(installed ? spec.done : spec.reminder);
  return installed;
}
