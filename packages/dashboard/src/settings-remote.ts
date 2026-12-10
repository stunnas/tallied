// Reads the owner's tallied.yml from GitHub for Settings, once they've signed in: the file on the Tallied repo's default
// branch, through GitHub's contents API, with the sign-in token. Only api.github.com is asked, and only for this one
// file of the repo the page is served from (site.ts reads it from the github.io address); the answer is checked by
// Settings with the run's own reader. Every way it can fail ends in a problem the page can show, naming no value.

import { MAX_CONFIG_BYTES } from "@tallied/core/read-config";
import type { Site } from "./site.ts";

/** The run's own limit: readConfig refuses a larger tallied.yml, so a larger answer isn't read in at all. */
const MAX_BYTES = MAX_CONFIG_BYTES;

export type RemoteConfig =
  | { readonly ok: true; readonly text: string }
  | {
      readonly ok: false;
      readonly problem: string;
      /** Whether GitHub refused the token, so the page signs out. */
      readonly signedOut: boolean;
    };

/** The repo's tallied.yml, read with the sign-in token. */
export async function remoteConfig(site: Site, token: string, fetcher: typeof fetch = fetch): Promise<RemoteConfig> {
  if (site.owner === undefined || site.repo === undefined) {
    return {
      ok: false,
      problem: "Settings can only read tallied.yml on a github.io address, where it knows the repo.",
      signedOut: false,
    };
  }
  const url = `https://api.github.com/repos/${encodeURIComponent(site.owner)}/${encodeURIComponent(site.repo)}/contents/tallied.yml`;
  let response: Response;
  try {
    response = await fetcher(url, {
      headers: {
        accept: "application/vnd.github.raw+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
      },
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    return {
      ok: false,
      problem: "GitHub couldn't be reached. Check your connection, then try again.",
      signedOut: false,
    };
  }
  if (response.status === 401) {
    return { ok: false, problem: "Your sign-in has ended. Sign in again to edit Settings.", signedOut: true };
  }
  if (response.status === 403 || response.status === 404) {
    return {
      ok: false,
      problem:
        "GitHub didn't give tallied.yml to this sign-in: check the sign-in App is installed on this repo, or try again later.",
      signedOut: false,
    };
  }
  if (!response.ok) {
    return { ok: false, problem: `GitHub answered ${response.status}. Try again in a minute.`, signedOut: false };
  }
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_BYTES) {
    return { ok: false, problem: "tallied.yml is larger than Settings reads.", signedOut: false };
  }
  try {
    const text = await response.text();
    return new TextEncoder().encode(text).length > MAX_BYTES
      ? { ok: false, problem: "tallied.yml is larger than Settings reads.", signedOut: false }
      : { ok: true, text };
  } catch {
    return { ok: false, problem: "GitHub's answer stopped partway. Try again.", signedOut: false };
  }
}
