// Shared test data for publish() and the leak test, and smallYear() for the data file's readers: small sets of repos
// and days whose published figures are easy to work out by hand. Not used outside tests; other packages' tests import it as @tallied/core/test-data.
import { type ResolvedConfig, resolveConfig } from "../schema/config.ts";
import { SCHEMA_VERSION } from "../schema/version.ts";
import type { Collected, CollectedDay, CollectedRepo } from "./collected.ts";

export function repo(
  id: string,
  name: string,
  isPrivate: boolean,
  groups: readonly string[],
  extra: { readonly databaseId?: number; readonly ownerId?: string } = {},
): CollectedRepo {
  return { id, name, private: isPrivate, groups, ...extra };
}

/**
 * One repo-day where every count is `n` and lines are 10 * n, all in one language. Its n commits are feat commits of
 * 11 lines each, 10 minutes apart from 09:00 UTC, so they form one session of 10 * (n - 1) minutes.
 */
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
    importedAdded: 0,
    importedRemoved: 0,
    languages: [{ name: language, added: 10 * n, removed: n }],
    commitHours: { "9": n },
    commitTypes: n > 0 ? { feat: n } : {},
    commitSizes: [0, n, 0, 0, 0, 0],
    subjectLengths: [0, 0, n, 0, 0],
    // Its n PRs merged within the hour, and its n reviews approvals.
    ...(n > 0 ? { prMergeHours: { "0": n }, reviewOutcomes: { approved: n } } : {}),
    commitTimes: Array.from({ length: n }, (_, i) => Date.parse(`${date}T09:00:00Z`) + i * 600_000),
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
  p1: "R_kgDOnorow1",
  p2: "R_kgDOnorow2",
  p3: "R_kgDOnorow3",
  legacy: "MDEwOlJlcG9zaXRvcnkxMjM+NDU2/w==",
} as const;

/** Numeric IDs, as a source gives them: two of repos with no row and no listing, and two the public config lists. */
export const DATABASE_ID = {
  p2: 734_000_201,
  p3: 812_345_678,
  anon: 650_000_101,
  listed: 650_000_202,
} as const;

/** The node ID of acme, the owner of two private repos, as its source gives it. */
export const ACME_OWNER_ID = "O_kgDOacme01";

/**
 * A public repo, a named private repo and an anonymous-row private repo, all in Studio; four private repos with no row
 * and no listing (acme/alpha in Studio and Client, acme/beta in Client, octo-cat/gamma in Personal, and octo-cat/epsilon
 * in Personal with a legacy node ID); and a private repo with no row that the Personal group lists by node ID.
 */
export const REPOS: readonly CollectedRepo[] = [
  repo(ID.pub, "octo-cat/site", false, ["Studio"]),
  repo(ID.named, "octo-cat/named-app", true, ["Studio"]),
  repo(ID.anon, "octo-cat/anon-app", true, ["Studio"], { databaseId: DATABASE_ID.anon }),
  repo(ID.p1, "acme/alpha", true, ["Studio", "Client"], { ownerId: ACME_OWNER_ID }),
  repo(ID.p2, "acme/beta", true, ["Client"], { databaseId: DATABASE_ID.p2, ownerId: ACME_OWNER_ID }),
  repo(ID.p3, "octo-cat/gamma", true, ["Personal"], { databaseId: DATABASE_ID.p3 }),
  repo(ID.listed, "octo-cat/delta", true, ["Personal"], { databaseId: DATABASE_ID.listed }),
  repo(ID.legacy, "octo-cat/epsilon", true, ["Personal"]),
];

/** Settings that name one private repo and give another anonymous row 1. */
export const EXPOSE = { named: { repos: [ID.named] }, private: { anonymousRows: [{ id: ID.anon, number: 1 }] } };

/**
 * A small year for readers of the data file (the dashboard's tests): one public and one private repo in Studio, and
 * ten commits on three days, 24 and 25 November in a row, five public and five private. 25 November 2026 is a Wednesday.
 */
export function smallYear(): Collected {
  return collected(
    [repo(ID.pub, "octo-cat/site", false, ["Studio"]), repo(ID.p1, "octo-cat/secret", true, ["Studio"])],
    [
      day("2026-11-24", ID.pub, 3),
      day("2026-11-25", ID.pub, 2),
      day("2026-11-25", ID.p1, 4),
      day("2026-11-30", ID.p1, 1),
    ],
  );
}
