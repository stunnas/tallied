// Where the dashboard finds what it shows. A run publishes it at <site>/dashboard/, beside tallied.json and cards/, so
// every address is relative to the page: the same files whether the site is <owner>.github.io/<repo>/, a user site at
// <owner>.github.io/, or a custom domain. The owner and repo are read from a github.io address only, for the login and
// the link to the runs; on a custom domain they're unknown and the page says less, never guesses.

/** The account and repo a github.io address belongs to; undefined parts on a custom domain. */
export interface Site {
  /** The login, from <owner>.github.io. */
  readonly owner: string | undefined;
  /** The repo serving the site: the first path part, or <owner>.github.io for a user site. */
  readonly repo: string | undefined;
}

/** The account and repo of the page at `url`, a dashboard page under <site>/dashboard/. */
export function siteOf(url: URL): Site {
  const host = /^([a-z\d](?:[a-z\d-]{0,37}[a-z\d])?)\.github\.io$/i.exec(url.hostname);
  if (host === null) return { owner: undefined, repo: undefined };
  const owner = host[1] ?? "";
  const parts = url.pathname.split("/").filter((part) => part !== "");
  // A user site serves the dashboard at /dashboard/; a project site at /<repo>/dashboard/.
  const repo = parts[0] === "dashboard" || parts.length === 0 ? `${owner}.github.io` : parts[0];
  return { owner, repo };
}

/** The deployed data file, one folder up from the dashboard. */
export const dataUrl = (page: URL) => new URL("../tallied.json", page);

/** A card's published SVG, wide by default, one folder up from the dashboard. */
export const cardUrl = (page: URL, card: string, width: "wide" | "narrow" = "wide") =>
  new URL(`../cards/${card}${width === "narrow" ? "-narrow" : ""}.svg`, page);

/** The repo's Actions page, where the runs are; undefined when the repo is unknown. */
export const runsUrl = (site: Site) =>
  site.owner === undefined || site.repo === undefined
    ? undefined
    : `https://github.com/${encodeURIComponent(site.owner)}/${encodeURIComponent(site.repo)}/actions`;
