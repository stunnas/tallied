// Loads the card settings the run drew the cards with, cards/look.json, and checks it with core's own reader, as
// load.ts does tallied.json. On a github.io site the file's login must be the site's owner, since the profile card shows
// it: that catches a file left from another account's run or copied in by hand. It's a check on the files beside this
// script, not against whoever deploys both. Every failure ends in a problem the studio shows as text, never a value
// from the file.
import { type LookFile, readLookFile } from "@tallied/core";
import { siteOf } from "./site.ts";

export type LookLoaded =
  | { readonly ok: true; readonly look: LookFile }
  | { readonly ok: false; readonly problem: string; readonly hint: string };

const MISSING: LookLoaded = {
  ok: false,
  problem: "The card settings aren't published yet.",
  hint: "Runs on Tallied v0.5.2 or later publish cards/look.json beside the cards. The next run writes it.",
};

/** Reads the look file's text, for the dashboard at `page`. */
export function readLook(text: string, page: URL): LookLoaded {
  const read = readLookFile(text);
  if (!read.ok) {
    const newer = "version" in read && read.version === "newer";
    return {
      ok: false,
      problem: "cards/look.json couldn't be read.",
      hint: newer
        ? "Reload the page: the run that wrote it published its dashboard too."
        : "The next run writes it again.",
    };
  }
  const owner = siteOf(page).owner;
  if (owner !== undefined && owner.toLowerCase() !== read.value.login.toLowerCase()) {
    return {
      ok: false,
      problem: "cards/look.json names another account than this site's.",
      hint: "The next run writes it again.",
    };
  }
  return { ok: true, look: read.value };
}

const OFFLINE: LookLoaded = {
  ok: false,
  problem: "cards/look.json couldn't be fetched.",
  hint: "Check the connection and reload the page.",
};

/** Fetches and reads the look file at `url`, for the dashboard at `page`. Never rejects. */
export async function loadLook(url: URL, page: URL, fetcher: typeof fetch = fetch): Promise<LookLoaded> {
  let response: Response;
  try {
    response = await fetcher(url, { cache: "no-cache" });
  } catch {
    return OFFLINE;
  }
  if (response.status === 404) return MISSING;
  if (!response.ok) return { ok: false, problem: "cards/look.json couldn't be fetched.", hint: "Reload the page." };
  let text: string;
  try {
    text = await response.text();
  } catch {
    // The body broke off partway.
    return OFFLINE;
  }
  return readLook(text, page);
}
