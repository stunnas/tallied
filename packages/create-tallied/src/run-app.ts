// The run App: the GitHub App each run reads activity through (template/README.md → Step 4 to Step 6, which this does).
// It's made through GitHub's App manifest flow (app-manifest.ts). Then the private key goes into `tallied-sources` as a
// secret (through gh, on stdin) and the client ID as a variable, the person installs the App, and its logo is offered
// for its page (app-logo.ts).
//
// The private key passes through this process's memory once: it's never printed and never written to a file; only gh
// (which fetches it in the swap and stores it) and the App's own signing see it. The App's client secret and webhook
// secret, which the same answer carries, are dropped: the run doesn't use them. On a later run the key can't be read
// back (GitHub never shows a secret's value), so a stored client ID and key mean the step is done, and the install can
// be checked only while the key is still in memory: in the run that creates the App.

import { type LogoIo, offerLogo } from "./app-logo.ts";
import { type AppApi, type AppFlowIo, appJwt, awaitInstall, createApp, type Key, type Wait } from "./app-manifest.ts";
import { SetupError } from "./errors.ts";
import { field, reason } from "./github.ts";
import { DETAILS_STEP, INSTALL_STEP } from "./guide.ts";
import type { StartStatus } from "./ui.ts";

export const KEY_ENVIRONMENT = "tallied-sources";
export const CLIENT_ID_VARIABLE = "TALLIED_APP_CLIENT_ID";
export const KEY_SECRET = "TALLIED_APP_KEY";

/** The run App's repository permissions: read-only, exactly the four the guide lists. */
export const PERMISSIONS = { contents: "read", issues: "read", metadata: "read", pull_requests: "read" } as const;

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

/** Everything the run App step reaches outside the process, so tests can stand in for each. */
export interface RunAppIo extends AppFlowIo, LogoIo {
  /** Whether there's a terminal: without one the App isn't made, as nobody could follow its install wait. */
  readonly terminal: boolean;
  readonly key: Key;
  readonly status: StartStatus;
  /** Stores an environment secret through gh, the value on stdin; false when gh couldn't. */
  readonly setSecret: (repo: string, environment: string, name: string, value: string) => Promise<boolean>;
  /** Requests as the App itself, signed with its key: for checking where it's installed. */
  readonly appApi: AppApi;
  readonly now: () => Date;
  readonly wait: Wait;
}

/**
 * How the step ended: `skipped` (no terminal to follow it in, so nothing was made), `stored` (the client ID and key are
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
    io.say(`The run App's client ID and key are already in ${KEY_ENVIRONMENT}.`, "ok");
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

  if (!io.terminal) {
    io.say("Making the run App needs a terminal to follow its install in, so it was left for now.", "warn");
    return "skipped";
  }
  io.say("Opening your browser to create the run App: read-only, and only on your account.");
  const app = await createApp(io, owner, {
    label: "run App",
    permissions: PERMISSIONS,
    permissionsText: "read-only permissions",
    manifest: (redirectUrl) => manifestFor(owner, `https://github.com/${repo}`, redirectUrl),
  });
  io.say(`Created the run App ${app.slug}.`, "ok");
  // The key first, while it's in memory: it can't be fetched again, and a key stored without its client ID is paired by
  // hand from the App's page.
  if (!(await io.setSecret(repo, KEY_ENVIRONMENT, KEY_SECRET, app.pem)))
    throw new SetupError(
      `gh couldn't store the run App's key, and it can't be fetched again. In the App's settings (${app.settings}) generate a private key; ` +
        `in ${KEY_ENVIRONMENT}, add it as ${KEY_SECRET} and the client ID ${app.clientId} as ${CLIENT_ID_VARIABLE} (Tallied's setup guide, ${DETAILS_STEP.title}); ` +
        `then install it: ${app.install}. Don't run this again until both are added, or it makes a second App.`,
    );
  const added = await io.api("POST", `repos/${repo}/environments/${KEY_ENVIRONMENT}/variables`, {
    name: CLIENT_ID_VARIABLE,
    value: app.clientId,
  });
  if (added.status !== 201)
    throw new SetupError(
      `GitHub didn't store the run App's client ID (${reason(added)}): add ${CLIENT_ID_VARIABLE} = ${app.clientId} to ${KEY_ENVIRONMENT} by hand ` +
        `(Tallied's setup guide, ${DETAILS_STEP.title}), then install it: ${app.install}`,
    );
  io.say(`Stored its client ID and key in ${KEY_ENVIRONMENT}.`, "ok");
  const state = (await installed(io, owner, app.install, app.clientId, app.pem)) ? "installed" : "stored";
  await offerLogo(io, "run", app.settings);
  return state;
}

/** Has the App installed on the owner's account, checking with a request signed by its key; skippable. */
function installed(io: RunAppIo, owner: string, url: string, clientId: string, pem: string): Promise<boolean> {
  return awaitInstall(io, {
    url,
    intro:
      "Now install it. What you pick is what Tallied reads: all your repos, or only some, to keep private ones out.",
    opened: true,
    check: async () => {
      const listed = await io.appApi(appJwt(clientId, pem, io.now()), "GET", "app/installations");
      if (listed.status !== 200) return `GitHub didn't say where it's installed (${reason(listed)}).`;
      const installs = Array.isArray(listed.body) ? listed.body : [];
      return installs.some((i) => String(field(field(i, "account"), "login")).toLowerCase() === owner.toLowerCase())
        ? undefined
        : `It isn't installed on ${owner} yet.`;
    },
    done: `The run App is installed on ${owner}.`,
    reminder: `Install it before the first run, if you haven't: ${url}`,
  });
}
