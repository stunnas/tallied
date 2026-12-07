// Reads the README snippet a run publishes at cards/README.md: one <img> per wide card, each with the alt text the run
// wrote for it from the data file and tallied.yml. The dashboard uses it for two things the data file alone can't
// give: each card's full alt text (the Languages card's alt text needs tallied.yml, which isn't published), and
// which cards the run drew (the Split card only once its first publish was approved). Scoped cards (<card>-<n>) aren't
// read: the deck has no tabs for them.

import { unescapeAttribute } from "@tallied/render-cards/escape";

/** Each card's alt text, by its name ("rhythm", "split"), from the snippet's <img> tags. Anything else is ignored. */
export function cardAlts(snippet: string): ReadonlyMap<string, string> {
  const alts = new Map<string, string>();
  for (const match of snippet.matchAll(/<img src="[^"]*\/cards\/([a-z-]+)\.svg" alt="([^"]*)"/g)) {
    const [, card, alt] = match;
    if (card !== undefined && alt !== undefined && !alts.has(card)) alts.set(card, unescapeAttribute(alt));
  }
  return alts;
}

/** The snippet, or an empty map when it can't be read: the page then falls back to plain names and no Split tab. */
export async function loadAlts(url: URL, fetcher: typeof fetch = fetch): Promise<ReadonlyMap<string, string>> {
  try {
    const response = await fetcher(url, { cache: "no-cache" });
    return response.ok ? cardAlts(await response.text()) : new Map();
  } catch {
    return new Map();
  }
}
