// Reads the owner's tallied.yml from GitHub for Settings, once they've signed in: the file on the Tallied repo's default
// branch, through GitHub's contents API, with the sign-in token (github-api.ts makes the request). Only api.github.com
// is asked, and only for this one file of the repo the page is served from (site.ts reads it from the github.io
// address); the answer is checked by Settings with the run's own reader. Every way it can fail ends in a problem the
// page can show, naming no value.

import { MAX_CONFIG_BYTES } from "@tallied/core/read-config";
import { GitHubProblem, repoClient } from "./github-api.ts";
import type { Site } from "./site.ts";

export type RemoteConfig =
  | { readonly ok: true; readonly text: string }
  | {
      readonly ok: false;
      readonly problem: string;
      /** Whether GitHub refused the token, so the page signs out. */
      readonly signedOut: boolean;
    };

/** What Settings says of a tallied.yml larger than the run's limit, when it reads it and when Save reads it again. */
export const TOO_LARGE = "tallied.yml is larger than Settings reads.";

/** What's said when reading tallied.yml failed in a way GitHub didn't explain. */
export const UNREAD = "tallied.yml couldn't be read. Try again.";

/** The repo's tallied.yml, read with the sign-in token. */
export async function remoteConfig(site: Site, token: string, fetcher: typeof fetch = fetch): Promise<RemoteConfig> {
  const client = repoClient(site, token, fetcher);
  if (!client.ok) return { ok: false, problem: client.problem, signedOut: false };
  try {
    const answer = await client.send("reading tallied.yml", "/contents/tallied.yml", {
      accept: "application/vnd.github.raw+json",
      refused: () =>
        "GitHub didn't give tallied.yml to this sign-in: check the sign-in App is installed on this repo, or try again later.",
      // The run's own limit: readConfig refuses a larger tallied.yml, so a larger answer isn't read in at all.
      limit: { bytes: MAX_CONFIG_BYTES, problem: TOO_LARGE },
    });
    return { ok: true, text: answer.text };
  } catch (error) {
    if (error instanceof GitHubProblem) return { ok: false, problem: error.message, signedOut: error.signedOut };
    console.error(error);
    return { ok: false, problem: UNREAD, signedOut: false };
  }
}
