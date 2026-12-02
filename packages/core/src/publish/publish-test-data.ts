// Shared test data for publish() and the leak test: a small set of repos and days whose published figures are easy to
// work out by hand. Not used outside tests.
import { type ResolvedConfig, resolveConfig } from "../schema/config.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import type { Collected, CollectedDay, CollectedRepo } from "./collected.ts";

export function repo(
  id: string,
  name: string,
  isPrivate: boolean,
  groups: readonly string[],
  databaseId?: number,
): CollectedRepo {
  return databaseId === undefined
    ? { id, name, private: isPrivate, groups }
    : { id, name, private: isPrivate, groups, databaseId };
}

/** One repo-day where every count is `n` and lines are 10 * n, all in one language. */
export function day(date: string, repoId: string, n: number, language = "TypeScript"): CollectedDay {
  return {
    date,
    repo: repoId,
    commits: n,
    prsOpened: n,
    prsMerged: n,
    reviews: n,
    issuesOpened: n,
    linesAdded: 10 * n,
    linesRemoved: n,
    languages: [{ name: language, added: 10 * n, removed: n }],
  };
}

export function collected(repos: readonly CollectedRepo[], days: readonly CollectedDay[]): Collected {
  return { generatedAt: "2026-12-01T06:00:00Z", timezone: "UTC", repos, days };
}

export function config(extra: Record<string, unknown> = {}): ResolvedConfig {
  return resolveConfig({
    schemaVersion: SCHEMA_VERSION,
    sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
    groups: [
      { label: "Studio", sources: ["s1"] },
      { label: "Client", sources: ["s1"] },
      { label: "Personal", sources: ["s1"], repos: [ID.listed] },
    ],
    ...extra,
  });
}

// Repo node IDs: made-up values in the real format.
export const ID = {
  pub: "R_kgDOpublic",
  named: "R_kgDOnamed1",
  anon: "R_kgDOanon01",
  listed: "R_kgDOlisted",
  h1: "R_kgDOhidden1",
  h2: "R_kgDOhidden2",
  h3: "R_kgDOhidden3",
} as const;

/** A private repo's numeric ID, as a source gives it. */
export const H3_DATABASE_ID = 812_345_678;

/**
 * A public repo, a named private repo and an anonymous-row private repo, all in Studio; three private repos with no row
 * (acme/alpha in Studio and Client, acme/beta in Client, octo-cat/gamma in Personal, with a numeric ID); and a private
 * repo with no row that the Personal group lists by node ID.
 */
export const REPOS: readonly CollectedRepo[] = [
  repo(ID.pub, "octo-cat/site", false, ["Studio"]),
  repo(ID.named, "octo-cat/named-app", true, ["Studio"]),
  repo(ID.anon, "octo-cat/anon-app", true, ["Studio"]),
  repo(ID.h1, "acme/alpha", true, ["Studio", "Client"]),
  repo(ID.h2, "acme/beta", true, ["Client"]),
  repo(ID.h3, "octo-cat/gamma", true, ["Personal"], H3_DATABASE_ID),
  repo(ID.listed, "octo-cat/delta", true, ["Personal"]),
];

/** Settings that name one private repo and give another anonymous row 1. */
export const EXPOSE = { named: { repos: [ID.named] }, private: { anonymousRows: [{ id: ID.anon, number: 1 }] } };
