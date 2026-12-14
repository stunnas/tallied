// The run App: the GitHub App each run reads activity through (template/README.md → Step 4 to Step 6, which this does).
// It's created through GitHub's App manifest flow: a page served on this computer only (manifest-page.ts) sends GitHub
// the App's settings, the person confirms in their browser, and GitHub sends a one-time code back to that page, which
// the command swaps for the App's details. Then the private key goes into `tallied-sources` as a secret (through gh, on
// stdin) and the client ID as a variable, and the person installs the App.
//
// The private key passes through this process's memory once: it's never printed and never written to disk; only gh
// (which fetches it in the swap and stores it) and the App's own signing see it. The App's client secret and webhook
// secret, which the same answer carries, are dropped: the run doesn't use them. Before anything is stored, the answer
// must be an App owned by the person running this, with exactly the read-only permissions asked for, so a code someone
// else got to the page can't put their App here. On a later run the key can't be read back (GitHub never shows a
// secret's value), so a stored client ID and key mean the step is done, and the install can be checked only while the
// key is still in memory: in the run that creates the App.

import { createSign, randomBytes } from "node:crypto";
import { SetupError } from "./errors.ts";
import { type Answer, type Api, field, reason } from "./github.ts";
import { DETAILS_STEP, INSTALL_STEP } from "./guide.ts";

export const KEY_ENVIRONMENT = "tallied-sources";
export const CLIENT_ID_VARIABLE = "TALLIED_APP_CLIENT_ID";
export const KEY_SECRET = "TALLIED_APP_KEY";

/** The run App's repository permissions: read-only, exactly the four the guide lists. */
export const PERMISSIONS = { contents: "read", issues: "read", metadata: "read", pull_requests: "read" } as const;

/** The shape of a code GitHub gives back in the manifest flow: checked where it arrives and again before it's used. */
export const CODE_SHAPE = /^[\w-]{1,100}$/;

/** The manifest GitHub creates the run App from. */
export function manifestFor(owner: string, repoUrl: string, redirectUrl: string): Record<string, unknown> {
  return {
    name: `${owner}-tallied`,
    url: repoUrl,
    description: "Reads my activity, read-only, for my Tallied stats.",
    hook_attributes: { url: repoUrl, active: false },
    redirect_url: redirectUrl,
    public: false,
    default_permissions: PERMISSIONS,
    default_events: [],
  };
}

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

/** Everything the run App step reaches outside the process, so tests can stand in for each. */
export interface RunAppIo {
  readonly api: Api;
  readonly say: (line: string) => void;
  /** Asks and waits; undefined when there's no terminal. */
  readonly ask: (question: string) => Promise<string | undefined>;
  /** Opens a page in the browser, best effort (the address is printed too). */
  readonly open: (url: string) => Promise<void>;
  readonly page: ManifestPage;
  /** Stores an environment secret through gh, the value on stdin; false when gh couldn't. */
  readonly setSecret: (repo: string, environment: string, name: string, value: string) => Promise<boolean>;
  /** A request as the App itself, signed with its key: for checking where it's installed. May reject. */
  readonly appApi: (jwt: string, path: string) => Promise<Answer>;
  readonly now: () => Date;
}

/**
 * How the step ended: `skipped` (no terminal to confirm in, so nothing was made), `stored` (the client ID and key are
 * in tallied-sources, the install not confirmed: made before, or installing was skipped or couldn't be checked), or
 * `installed` (made now and its install confirmed).
 */
export type RunAppState = "skipped" | "stored" | "installed";

/** Creates the run App and stores its client ID and key, unless both are already stored; then has it installed. */
export async function runApp(io: RunAppIo, owner: string, repo: string): Promise<RunAppState> {
  const env = `repos/${repo}/environments/${KEY_ENVIRONMENT}`;
  const variable = await io.api("GET", `${env}/variables/${CLIENT_ID_VARIABLE}`);
  const secret = await io.api("GET", `${env}/secrets/${KEY_SECRET}`);
  for (const [answer, what] of [
    [variable, `the ${CLIENT_ID_VARIABLE} variable`],
    [secret, `the ${KEY_SECRET} secret`],
  ] as const)
    if (answer.status !== 200 && answer.status !== 404)
      throw new SetupError(`GitHub didn't say whether ${KEY_ENVIRONMENT} has ${what} (${reason(answer)}).`);
  if (variable.status === 200 && secret.status === 200) {
    io.say(`The run App's client ID and key are already in ${KEY_ENVIRONMENT}.`);
    return "stored";
  }
  if (variable.status === 200 || secret.status === 200) {
    const [has, missing] =
      variable.status === 200 ? [CLIENT_ID_VARIABLE, KEY_SECRET] : [KEY_SECRET, CLIENT_ID_VARIABLE];
    throw new SetupError(
      `${KEY_ENVIRONMENT} has ${has} but not ${missing}: add ${missing} from the run App's page (Tallied's setup guide, ${DETAILS_STEP.title}), ` +
        `install it (${INSTALL_STEP.title}), then run this again.`,
    );
  }

  if (
    (await io.ask("Press Enter to create the run App in your browser (read-only, only on your account): ")) ===
    undefined
  ) {
    io.say("Making the run App needs a terminal to confirm in, so it was left for now.");
    return "skipped";
  }
  const state = randomBytes(24).toString("hex");
  const repoUrl = `https://github.com/${repo}`;
  const page = await io.page.start(state, (redirectUrl) => manifestFor(owner, repoUrl, redirectUrl));
  let code: string;
  try {
    io.say(`If your browser doesn't open, go to ${page.url}`);
    await io.open(page.url);
    code = await page.code.catch((error: unknown) => {
      throw new SetupError(
        error instanceof Error && error.message === "timed out"
          ? "The run App wasn't confirmed in the browser in time: run this again to start over."
          : "The page on this computer stopped before GitHub sent the code back: run this again to start over.",
      );
    });
  } finally {
    // The page is done once the code is in: nothing more should reach it.
    page.close();
  }
  if (!CODE_SHAPE.test(code)) throw new SetupError("The code GitHub sent back wasn't one it gives.");
  const made = await io.api("POST", `app-manifests/${code}/conversions`);
  if (made.status !== 201) throw new SetupError(`GitHub didn't create the run App (${reason(made)}).`);
  return store(io, owner, repo, made.body);
}

/** The App's details from GitHub's answer, checked: this person's App, with exactly the permissions asked for. */
function madeApp(body: unknown, owner: string) {
  const clientId = field(body, "client_id");
  const pem = field(body, "pem");
  const slug = field(body, "slug");
  const settings = field(body, "html_url");
  if (
    typeof clientId !== "string" ||
    !/^[\w.-]{1,100}$/.test(clientId) ||
    typeof pem !== "string" ||
    typeof slug !== "string" ||
    !/^[a-z0-9-]{1,100}$/.test(slug) ||
    settings !== `https://github.com/apps/${slug}`
  )
    throw new SetupError("GitHub's answer for the new run App was missing its details: nothing was stored.");
  const appOwner = field(field(body, "owner"), "login");
  if (typeof appOwner !== "string" || appOwner.toLowerCase() !== owner.toLowerCase())
    throw new SetupError(
      `The App GitHub sent back isn't owned by ${owner}: nothing was stored. Delete it from your GitHub Apps if you don't know it, then run this again.`,
      false,
    );
  const permissions = field(body, "permissions");
  const granted = typeof permissions === "object" && permissions !== null ? Object.entries(permissions) : [];
  const asked = Object.entries(PERMISSIONS);
  if (granted.length !== asked.length || asked.some(([name, level]) => field(permissions, name) !== level))
    throw new SetupError(
      `The App GitHub sent back doesn't have exactly the read-only permissions asked for: nothing was stored. Delete it on its page (${settings}), then run this again.`,
      false,
    );
  return { clientId, pem, slug, settings };
}

async function store(io: RunAppIo, owner: string, repo: string, body: unknown): Promise<RunAppState> {
  const app = madeApp(body, owner);
  const install = `https://github.com/apps/${app.slug}/installations/new`;
  io.say(`Created the run App ${app.slug}.`);
  // The key first, while it's in memory: it can't be fetched again, and a key stored without its client ID is paired by
  // hand from the App's page.
  if (!(await io.setSecret(repo, KEY_ENVIRONMENT, KEY_SECRET, app.pem)))
    throw new SetupError(
      `gh couldn't store the run App's key, and it can't be fetched again. On the App's page (${app.settings}) generate a private key; ` +
        `in ${KEY_ENVIRONMENT}, add it as ${KEY_SECRET} and the client ID ${app.clientId} as ${CLIENT_ID_VARIABLE} (Tallied's setup guide, ${DETAILS_STEP.title}); ` +
        `then install it: ${install}. Don't run this again until both are added, or it makes a second App.`,
    );
  const added = await io.api("POST", `repos/${repo}/environments/${KEY_ENVIRONMENT}/variables`, {
    name: CLIENT_ID_VARIABLE,
    value: app.clientId,
  });
  if (added.status !== 201)
    throw new SetupError(
      `GitHub didn't store the run App's client ID (${reason(added)}): add ${CLIENT_ID_VARIABLE} = ${app.clientId} to ${KEY_ENVIRONMENT} by hand ` +
        `(Tallied's setup guide, ${DETAILS_STEP.title}), then install it: ${install}`,
    );
  io.say(`Stored its client ID and key in ${KEY_ENVIRONMENT}.`);
  return (await installed(io, owner, install, app.clientId, app.pem)) ? "installed" : "stored";
}

/** Has the App installed on the owner's account, checking with a request signed by its key; skippable. */
async function installed(io: RunAppIo, owner: string, url: string, clientId: string, pem: string): Promise<boolean> {
  io.say(
    "Next, install it. What you pick is what Tallied reads: all your repos, or only some, to keep private ones out.",
  );
  io.say(`If your browser doesn't open, go to ${url}`);
  await io.open(url);
  for (let tries = 0; tries < 3; tries++) {
    const answer = await io.ask("Press Enter once it's installed (or type skip): ");
    if (answer === undefined || answer.trim().toLowerCase() === "skip") break;
    let listed: Answer;
    try {
      listed = await io.appApi(appJwt(clientId, pem, io.now()), "app/installations");
    } catch {
      io.say("Where it's installed couldn't be checked from here.");
      break;
    }
    const installs = Array.isArray(listed.body) ? listed.body : [];
    if (
      listed.status === 200 &&
      installs.some((i) => String(field(field(i, "account"), "login")).toLowerCase() === owner.toLowerCase())
    ) {
      io.say(`The run App is installed on ${owner}.`);
      return true;
    }
    io.say(
      listed.status === 200
        ? `It isn't installed on ${owner} yet.`
        : `GitHub didn't say where it's installed (${reason(listed)}).`,
    );
  }
  io.say(`Install it before the first run, if you haven't: ${url}`);
  return false;
}

/** A JSON Web Token the App signs with its key, as GitHub's App authentication takes it: valid ten minutes at most. */
export function appJwt(clientId: string, pem: string, now: Date): string {
  const seconds = Math.floor(now.getTime() / 1000);
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({ iat: seconds - 60, exp: seconds + 540, iss: clientId })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(pem).toString("base64url");
  return `${unsigned}.${signature}`;
}
