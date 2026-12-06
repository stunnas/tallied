// What the gallery's pages share: each card's title, GitHub's anchor for a heading, and an image with escaped alt text.

import { escapeAttribute } from "../escape.ts";

/** Each card's title as the cards and the gallery write it, by the file name a run publishes it under. */
export const CARD_TITLES = {
  profile: "Profile",
  languages: "Languages",
  activity: "Activity",
  rhythm: "Rhythm",
  "pull-requests": "Pull requests",
  "commit-style": "Commit style",
  projects: "Projects",
  split: "Public and private",
} as const;

export type CardFile = keyof typeof CARD_TITLES;

/** GitHub's anchor for a heading: lower case, spaces as hyphens, punctuation other than hyphens dropped. */
export function anchor(heading: string): string {
  return heading
    .toLowerCase()
    .replaceAll(" ", "-")
    .replaceAll(/[^a-z0-9-]/g, "");
}

/**
 * An image for a README, its alt text escaped, with dir="auto" as a card's alt text asks. Images side by side take
 * `top`, so cards of different heights line up at their tops (GitHub keeps `align`).
 */
export function img(path: string, alt: string, top = false): string {
  return `<img src="${escapeAttribute(path)}" alt="${escapeAttribute(alt)}" dir="auto"${top ? ' align="top"' : ""}>`;
}

/**
 * A path under examples/ as written from a page in `dir` under examples/ ("" for examples/ itself). A path outside
 * `dir` would make a broken link, so it throws.
 */
export function relativeTo(dir: string, path: string): string {
  if (dir === "") return path;
  if (!path.startsWith(`${dir}/`)) throw new Error(`${path} isn't in ${dir}/`);
  return path.slice(dir.length + 1);
}

/** A drawn file's alt text, by its path under examples/; a file not drawn is a mistake, so it throws. */
export function altOf(alts: ReadonlyMap<string, string>, path: string): string {
  const alt = alts.get(path);
  if (alt === undefined) throw new Error(`No alt text for ${path}`);
  return alt;
}
