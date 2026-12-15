// Sign-in: the dashboard's Settings signs in through the person's own sign-in GitHub App and their own Cloudflare Worker
// (packages/worker), which swaps GitHub's sign-in code for a token and gives it only to the repo's owner. This step
// deploys the Worker to their Cloudflare account with wrangler (wrangler.ts), makes the App through GitHub's manifest
// flow (app-manifest.ts) with the Worker's callback, gives the Worker the App's client ID and client secret and a key
// of its own, checks the Worker sends sign-ins on to GitHub, sets the repository variable TALLIED_SIGN_IN_URL (which
// each run publishes for the dashboard to find, in `dashboard/sign-in.json`), then has the App installed on the
// Tallied repo only.
//
// The variable is set last of the Worker's parts, so it marks the step done: a later run that finds it changes nothing.
// The App's private key, which the manifest flow also returns, is used in memory only to check where the App is
// installed, then dropped: nothing stores it. The client secret goes to wrangler on stdin and is never printed or
// written to a file; the same for the Worker's own key. A stop after the App is made says what to do with it: delete
// it before running this again (a new run makes a new one), or, once the Worker is set up, add the variable by hand.

import { randomBytes } from "node:crypto";
import {
  type AppApi,
  type AppFlowIo,
  type Ask,
  appJwt,
  awaitInstall,
  createApp,
  type Key,
  type MadeApp,
  type Wait,
} from "./app-manifest.ts";
import { SetupError } from "./errors.ts";
import { type Answer, field, reason } from "./github.ts";
import type { StartStatus } from "./ui.ts";
import { type Account, type Cloudflare, nodeProblem, printable, workerName } from "./wrangler.ts";

export const SIGN_IN_VARIABLE = "TALLIED_SIGN_IN_URL";

/**
 * The sign-in App's repository permissions: Contents and Pull requests write for Save, Actions write for Approve and
 * run, Metadata read, which GitHub requires. Never Workflows, Administration, Secrets or Environments.
 */
export const SIGN_IN_PERMISSIONS = {
  actions: "write",
  contents: "write",
  metadata: "read",
  pull_requests: "write",
} as const;

/** The manifest GitHub creates the sign-in App from: it signs in through the Worker's callback only. */
export function signInManifestFor(
  owner: string,
  repoUrl: string,
  workerUrl: string,
  redirectUrl: string,
): Record<string, unknown> {
  return {
    name: `${owner}-tallied-sign-in`,
    url: repoUrl,
    description: "Signs me in to my Tallied dashboard's Settings, on my Tallied repo only.",
    hook_attributes: { url: repoUrl, active: false },
    redirect_url: redirectUrl,
    callback_urls: [`${workerUrl}/callback`],
    request_oauth_on_install: false,
    public: false,
    default_permissions: SIGN_IN_PERMISSIONS,
    default_events: [],
  };
}

/** Everything the sign-in step reaches outside the process, so tests can stand in for each. */
export interface SignInIo extends AppFlowIo {
  /** Asks and waits; undefined when there's no terminal. */
  readonly ask: Ask;
  readonly key: Key;
  readonly status: StartStatus;
  readonly cloudflare: Cloudflare;
  /** Requests as the App, or as an installation of it: for checking where it's installed. */
  readonly appApi: AppApi;
  /** Asks the Worker for a page without following a redirect. May reject. */
  readonly fetchWorker: (url: string) => Promise<{ readonly status: number; readonly location: string | null }>;
  readonly nodeVersion: string;
  readonly now: () => Date;
  readonly wait: Wait;
}

/**
 * How the step ended: `declined` (the person didn't want sign-in), `skipped` (no terminal to ask in), `set` (the Worker
 * is deployed and TALLIED_SIGN_IN_URL set, the install not confirmed: set before, or installing skipped or unchecked),
 * or `installed` (set up now and installed on the repo alone).
 */
export type SignInState = "declined" | "skipped" | "set" | "installed";

/** Sets up sign-in, unless TALLIED_SIGN_IN_URL is already set. */
export async function signIn(io: SignInIo, owner: string, repo: string, site: string): Promise<SignInState> {
  const existing = await io.api("GET", `repos/${repo}/actions/variables/${SIGN_IN_VARIABLE}`);
  if (existing.status === 200) {
    io.say(
      `Sign-in is already set up: ${SIGN_IN_VARIABLE} is ${printable(String(field(existing.body, "value")))}`,
      "ok",
    );
    return "set";
  }
  if (existing.status !== 404)
    throw new SetupError(`GitHub didn't say whether ${SIGN_IN_VARIABLE} is set (${reason(existing)}).`);

  const answer = await io.ask(
    "Set up sign-in, so your dashboard's Settings can edit tallied.yml and approve runs? It needs a free Cloudflare account. (Y/n): ",
  );
  if (answer === undefined) {
    io.say("Setting up sign-in needs a terminal to confirm in, so it was left for now.", "warn");
    return "skipped";
  }
  if (/^n/i.test(answer.trim())) {
    io.say("Sign-in left out: Settings stays read-only. Run this again to add it.", "note");
    return "declined";
  }
  const problem = nodeProblem(io.nodeVersion);
  if (problem !== undefined) throw new SetupError(`${problem} Update Node, then run this again.`);

  try {
    return await setUpSignIn(io, owner, repo, site);
  } finally {
    await io.cloudflare.close();
  }
}

/** The step past the question: Cloudflare, the App, the Worker's settings, the variable and the install. */
async function setUpSignIn(io: SignInIo, owner: string, repo: string, site: string): Promise<SignInState> {
  const account = await cloudflareAccount(io);
  const user = await io.api("GET", "user");
  const ownerId = field(user.body, "id");
  if (user.status !== 200 || typeof ownerId !== "number" || !Number.isSafeInteger(ownerId))
    throw new SetupError(`GitHub didn't say your account's ID (${reason(user)}).`);
  const name = workerName(repo.slice(repo.indexOf("/") + 1));
  const vars = { OWNER_ID: String(ownerId), DASHBOARD_URL: `${site}dashboard/` };

  // Deployed before the App exists, to learn its address for the App's callback; until it has the App's details it
  // refuses every sign-in, as it does with any setting missing.
  let first = await withStatus(io, `Deploying the sign-in Worker ${name} to Cloudflare`, () =>
    io.cloudflare.deploy(account.id, name, vars),
  );
  if ("noSubdomain" in first) {
    io.say(
      "Your Cloudflare account has no workers.dev subdomain yet, so wrangler will ask you for one now. It becomes part of " +
        "the Worker's public address (<name>.<subdomain>.workers.dev), which your site publishes, so pick one you're happy to show.",
      "warn",
    );
    if (!(await io.cloudflare.deployInTerminal(account.id, name, vars)))
      throw new SetupError("wrangler didn't register a workers.dev subdomain: run this again to try again.");
    first = await withStatus(io, `Deploying the sign-in Worker ${name} to Cloudflare`, () =>
      io.cloudflare.deploy(account.id, name, vars),
    );
    if ("noSubdomain" in first)
      throw new SetupError(
        `${first.problem} Register one in Cloudflare's dashboard (Workers & Pages), then run this again.`,
      );
  }
  if ("problem" in first) throw new SetupError(first.problem);
  const workerUrl = first.url;
  io.say(`Deployed the sign-in Worker: ${workerUrl}`, "ok");
  io.say("Opening your browser to create the sign-in App: it can write only to the repos it's installed on.");

  const app = await createApp(io, owner, {
    label: "sign-in App",
    permissions: SIGN_IN_PERMISSIONS,
    permissionsText: "permissions",
    manifest: (redirectUrl) => signInManifestFor(owner, `https://github.com/${repo}`, workerUrl, redirectUrl),
  });
  io.say(`Created the sign-in App ${app.slug}.`, "ok");
  io.say(`Your browser is on its install page: pick "Only select repositories" and choose ${repo} alone.`, "warn");
  const startOver = `Delete the App in its settings (${app.settings}/advanced), then run this again.`;
  if (app.clientSecret === undefined)
    throw new SetupError(`GitHub's answer for the sign-in App had no client secret. ${startOver}`);

  for (const [secret, value] of [
    ["CLIENT_SECRET", app.clientSecret],
    ["STATE_KEY", randomBytes(32).toString("hex")],
  ] as const)
    if (!(await io.cloudflare.putSecret(account.id, name, secret, value)))
      throw new SetupError(`wrangler couldn't give the Worker its ${secret}. ${startOver}`);
  const second = await withStatus(io, "Giving the Worker the App's details", () =>
    io.cloudflare.deploy(account.id, name, { ...vars, CLIENT_ID: app.clientId }),
  );
  if ("problem" in second) throw new SetupError(`${second.problem}\n${startOver}`);
  if (second.url !== workerUrl)
    throw new SetupError(`The Worker moved from ${workerUrl} to ${second.url} between deploys. ${startOver}`);
  if (
    !(await withStatus(io, "Checking the Worker sends sign-ins on to GitHub", () =>
      workerSendsSignIns(io, workerUrl, app.clientId),
    ))
  )
    throw new SetupError(
      `The Worker at ${workerUrl} didn't send sign-ins on to GitHub after ${WORKER_TRIES} tries. ${startOver}`,
    );

  const added = await io.api("POST", `repos/${repo}/actions/variables`, { name: SIGN_IN_VARIABLE, value: workerUrl });
  if (added.status !== 201)
    throw new SetupError(
      `GitHub didn't store ${SIGN_IN_VARIABLE} (${reason(added)}): add the repository variable ${SIGN_IN_VARIABLE} = ${workerUrl} by hand ` +
        `(Settings → Secrets and variables → Actions → Variables), then install the App on ${repo} alone: ${app.install}`,
    );
  io.say(`Set ${SIGN_IN_VARIABLE}, which the next run publishes for the dashboard.`, "ok");
  const settings = (id: number) => `https://github.com/settings/installations/${id}`;
  // Said once at most, however many checks the wait makes.
  const revokes = { unconfirmedSaid: false };
  const installed = await awaitInstall(io, {
    url: app.install,
    intro: `Install the sign-in App on ${repo} alone: pick "Only select repositories" and choose it. It can write there, so nowhere else.`,
    opened: true,
    check: () => installProblem(io, owner, repo, app, settings, revokes),
    done: `The sign-in App is installed on ${repo} alone.`,
    reminder: `Install it on ${repo} alone before signing in, if you haven't: ${app.install}`,
  });
  return installed ? "installed" : "set";
}

/** Runs one slow part with a status line showing, stopped however it ends. */
async function withStatus<T>(io: SignInIo, text: string, part: () => Promise<T>): Promise<T> {
  const status = io.status(text);
  try {
    return await part();
  } finally {
    status.stop();
  }
}

/** The Cloudflare account to deploy to, signing wrangler in first if it isn't. */
async function cloudflareAccount(io: SignInIo): Promise<Account> {
  let answer = await io.cloudflare.accounts();
  if ("signedOut" in answer) {
    io.say(
      "Sign in to Cloudflare in your browser (wrangler login): make a free account there if you have none.",
      "warn",
    );
    if (!(await io.cloudflare.login()))
      throw new SetupError("Signing in to Cloudflare didn't finish: run this again to try again.");
    answer = await io.cloudflare.accounts();
    if ("signedOut" in answer)
      throw new SetupError("wrangler still isn't signed in to Cloudflare: run this again to try again.");
  }
  if ("problem" in answer) throw new SetupError(answer.problem);
  const { accounts } = answer;
  const [only] = accounts;
  if (only === undefined) throw new SetupError("Your Cloudflare login has no account to deploy to.");
  if (accounts.length === 1) return only;
  for (const [i, account] of accounts.entries()) io.say(`${i + 1}. ${account.name}`);
  for (;;) {
    const picked = (await io.ask(`Which Cloudflare account should the Worker go in (1-${accounts.length})? `))?.trim();
    if (picked === undefined) throw new SetupError("Picking a Cloudflare account needs a terminal.");
    const account = /^\d+$/.test(picked) ? accounts[Number(picked) - 1] : undefined;
    if (account !== undefined) return account;
    io.say(`Type a number from 1 to ${accounts.length}.`, "warn");
  }
}

/** The statuses a redirect comes with; the Worker sends 303, and any of these would send the browser on. */
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/** How many times the Worker is asked, five seconds apart, before it's taken as not working. */
export const WORKER_TRIES = 6;

/** Whether the Worker sends a sign-in to GitHub with this client ID: it does only once every setting is in place. */
async function workerSendsSignIns(io: SignInIo, workerUrl: string, clientId: string): Promise<boolean> {
  // The nonce is one the dashboard could have made; the sign-in it starts is never finished.
  const nonce = randomBytes(32).toString("base64url");
  for (let tries = 0; tries < WORKER_TRIES; tries++) {
    if (tries > 0) await io.wait(5_000);
    try {
      const reply = await io.fetchWorker(`${workerUrl}/login?nonce=${nonce}`);
      const location = reply.location === null ? undefined : URL.parse(reply.location);
      if (
        REDIRECTS.has(reply.status) &&
        location?.origin === "https://github.com" &&
        location.pathname === "/login/oauth/authorize" &&
        location.searchParams.get("client_id") === clientId
      )
        return true;
    } catch {
      // Not answering yet: a new Worker can take a few seconds to be reachable.
    }
  }
  return false;
}

/**
 * Undefined when the App is installed on the repo and nothing else, else what's wrong; rejects when it can't tell. It
 * lists the repos with a short token of the installation's that can only read metadata, revoked once read.
 */
async function installProblem(
  io: SignInIo,
  owner: string,
  repo: string,
  app: MadeApp,
  settings: (id: number) => string,
  revokes: { unconfirmedSaid: boolean },
): Promise<string | undefined> {
  const jwt = appJwt(app.clientId, app.pem, io.now());
  const listed = await io.appApi(jwt, "GET", "app/installations");
  if (listed.status !== 200) return `GitHub didn't say where it's installed (${reason(listed)}).`;
  const mine = (Array.isArray(listed.body) ? listed.body : []).find(
    (i) => String(field(field(i, "account"), "login")).toLowerCase() === owner.toLowerCase(),
  );
  const id = field(mine, "id");
  if (typeof id !== "number") return `It isn't installed on ${owner} yet.`;
  if (field(mine, "repository_selection") !== "selected")
    return `It's installed on all your repos. Change it to only ${repo} in its settings: ${settings(id)}`;
  const made = await io.appApi(jwt, "POST", `app/installations/${id}/access_tokens`, {
    permissions: { metadata: "read" },
  });
  const token = field(made.body, "token");
  if (made.status !== 201 || typeof token !== "string")
    return `GitHub didn't say which repos it's on (${reason(made)}).`;
  let repos: Answer;
  try {
    repos = await io.appApi(token, "GET", "installation/repositories?per_page=100");
  } finally {
    const revoked = await io.appApi(token, "DELETE", "installation/token").catch(() => undefined);
    if (revoked?.status !== 204 && !revokes.unconfirmedSaid) {
      revokes.unconfirmedSaid = true;
      io.say(
        "GitHub didn't confirm revoking the read-only token used to check this; it expires within the hour.",
        "note",
      );
    }
  }
  if (repos.status !== 200) return `GitHub didn't say which repos it's on (${reason(repos)}).`;
  const onRepos = field(repos.body, "repositories");
  const names = (Array.isArray(onRepos) ? onRepos : [])
    .map((r) => field(r, "full_name"))
    .filter((n) => typeof n === "string");
  const same = (name: string) => name.toLowerCase() === repo.toLowerCase();
  const others = names.filter((name) => !same(name));
  if (others.length === 0)
    return names.some(same) ? undefined : `It isn't installed on ${repo} yet. Add it in its settings: ${settings(id)}`;
  return names.some(same)
    ? `It's installed on other repos too (${others.join(", ")}). Change it to only ${repo} in its settings: ${settings(id)}`
    : `It's installed on ${others.join(", ")}, not ${repo}. Change it to only ${repo} in its settings: ${settings(id)}`;
}
