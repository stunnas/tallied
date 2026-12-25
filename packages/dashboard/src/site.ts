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
  // A project site serves the dashboard at /<repo>/dashboard/, so "dashboard" is the second part (also for a repo
  // named dashboard, at /dashboard/dashboard/); a user site serves it at /dashboard/.
  const repo = parts[1] === "dashboard" ? parts[0] : `${owner}.github.io`;
  return { owner, repo };
}

/** The page the dashboard is open at, in the browser. */
export const here = () => new URL(window.location.href);

/** Where the run says the sign-in Worker is, beside the dashboard (the Action's signInFile). */
export const signInUrl = (page: URL) => new URL("sign-in.json", page);

/** The deployed data file, one folder up from the dashboard. */
export const dataUrl = (page: URL) => new URL("../tallied.json", page);

/** A card's published SVG, wide by default, one folder up from the dashboard: the address a README links to. */
export const cardUrl = (page: URL, card: string, width: "wide" | "narrow" = "wide") =>
  new URL(`../cards/${card}${width === "narrow" ? "-narrow" : ""}.svg`, page);

/** A trophy's tile, as the run publishes it under cards/trophies/. */
export const trophyUrl = (page: URL, id: string) => new URL(`../cards/trophies/${id}.svg`, page);

/**
 * An image the run published, as the page shows it: with the time the data file was made in its query, so a new publish
 * always fetches the images it drew, and the browser never shows a card cached from an earlier run beside the data
 * file's newer figures. Pages ignores the query. Between publishes the address stays the same, so the cache still
 * serves it.
 */
export const published = (url: URL, generatedAt: string): URL => {
  const versioned = new URL(url);
  versioned.searchParams.set("v", generatedAt);
  return versioned;
};

/** The README snippet the run publishes beside the cards, with each card's alt text (snippet.ts). */
export const snippetUrl = (page: URL) => new URL("../cards/README.md", page);

/** The card settings the run drew the cards with (core's look-file.ts), beside them. */
export const lookUrl = (page: URL) => new URL("../cards/look.json", page);

/** The repo's Actions page, where the runs are; undefined when the repo is unknown. */
export const runsUrl = (site: Site) =>
  site.owner === undefined || site.repo === undefined
    ? undefined
    : `https://github.com/${encodeURIComponent(site.owner)}/${encodeURIComponent(site.repo)}/actions`;
