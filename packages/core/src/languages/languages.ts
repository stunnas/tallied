// Which language names may be published. Only names on GitHub Linguist's list are: a file whose language isn't on it
// counts as Other, so a project- or client-named extension never becomes a published "language". The list is pinned
// to one Linguist release (linguist-languages.json says which, with its source commit) and updated by hand.

import linguist from "./linguist-languages.json" with { type: "json" };

export const OTHER_LANGUAGE = "Other";

const KNOWN: ReadonlySet<string> = new Set(linguist.names);

/** True for a name on the pinned Linguist list. Case matters: Linguist's names are exact. */
export function isKnownLanguage(name: string): boolean {
  return KNOWN.has(name);
}

/** True for a name that may appear in a published language list: one on Linguist's list, or Other. */
export function isPublishableLanguage(name: string): boolean {
  return name === OTHER_LANGUAGE || isKnownLanguage(name);
}

/** The name as it may be published: itself when it's on the list, otherwise Other. */
export function publishedLanguage(name: string): string {
  return isKnownLanguage(name) ? name : OTHER_LANGUAGE;
}
