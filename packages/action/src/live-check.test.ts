import { describe, expect, test } from "bun:test";
import { SCHEMA_VERSION } from "@tallied/core";
import { type Client, type CollectResult, identifySource } from "@tallied/source-github";

import { asAccount, KNOWN, knownProblems, LIVE_ACCOUNT, liveCheck } from "./live-check.ts";

const NOW = new Date("2026-12-07T06:00:00Z");
const PROFILE = { login: LIVE_ACCOUNT, id: "U_live", databaseId: 4242, createdAt: "2020-01-01T00:00:00Z" };
const CONFIG = [
  `schemaVersion: ${SCHEMA_VERSION}`,
  "timezone: UTC",
  "sources:",
  "  - label: s1",
  "    kind: github",
  "    secret: TALLIED_SOURCE_1",
].join("\n");

/** A stand-in for GitHub as the workflow's token sees it: no viewer of its own, and no /user/repos. */
function workflowToken(seen: string[] = []): Client {
  return {
    async graphql<T>(query: string) {
      seen.push(query.split(/[ ({]/)[1] ?? query);
      if (query.includes("viewer")) throw new Error("the workflow token has no user");
      if (query.startsWith("query Account(")) {
        return { data: { user: { ...PROFILE, followers: { totalCount: 7 } } } as T, errors: [] };
      }
      if (query.startsWith("query Owner(")) {
        return { data: { repositoryOwner: { __typename: "User", ...PROFILE } } as T, errors: [] };
      }
      throw new Error(`unexpected query: ${query}`);
    },
    async rest<T>(path: string): Promise<T> {
      throw new Error(`unexpected REST read: ${path}`);
    },
  };
}

const REPO = { id: "R_tallied", name: KNOWN.repo, private: false, groups: ["all"] };

/** A row whose commit style and merge times add up to its counts, as the data file's schema requires. */
function day(date: string, figures: Partial<Record<"commits" | "prsOpened" | "prsMerged" | "releases", number>>) {
  const commits = figures.commits ?? 0;
  const merged = figures.prsMerged ?? 0;
  return {
    date,
    repo: REPO.id,
    commits: 0,
    prsOpened: 0,
    prsMerged: 0,
    reviews: 0,
    issuesOpened: 0,
    linesAdded: 0,
    linesRemoved: 0,
    importedAdded: 0,
    importedRemoved: 0,
    languages: [],
    commitTimes: [],
    ...figures,
    commitHours: commits === 0 ? {} : { "12": commits },
    commitTypes: commits === 0 ? {} : { feat: commits },
    commitSizes: [commits, 0, 0, 0, 0, 0],
    ...(merged === 0 ? {} : { prMergeHours: { "1": merged } }),
  };
}

const knownDays = KNOWN.days.map(({ date, ...figures }) => day(date, figures));

describe("asAccount", () => {
  test("answers the source's identity reads from the account's public profile", async () => {
    const seen: string[] = [];
    const identity = await identifySource(asAccount(workflowToken(seen), LIVE_ACCOUNT), "s1", LIVE_ACCOUNT);
    expect(identity.viewer).toEqual(PROFILE);
    expect(identity.owner.login).toBe(LIVE_ACCOUNT);
    expect(seen).not.toContain("Viewer");
  });

  test("answers the followers read, and reads the profile once", async () => {
    const seen: string[] = [];
    const client = asAccount(workflowToken(seen), LIVE_ACCOUNT);
    await client.graphql("query Viewer { viewer { login id databaseId createdAt } }", {});
    const answer = await client.graphql<{ viewer: { followers: { totalCount: number } } }>(
      "query Followers { viewer { followers { totalCount } } }",
      {},
    );
    expect(answer.data.viewer.followers.totalCount).toBe(7);
    expect(seen.filter((name) => name === "Account")).toHaveLength(1);
  });

  test("sends a read it doesn't recognise to GitHub, where it fails", async () => {
    const client = asAccount(workflowToken(), LIVE_ACCOUNT);
    await expect(client.graphql("query Me { viewer { login } }", {})).rejects.toThrow("no user");
    await expect(client.rest("/user/emails")).rejects.toThrow("unexpected REST read");
  });

  test("stops when the account has no public profile", async () => {
    const missing: Client = {
      graphql: async <T>() => ({ data: { user: null } as T, errors: [] }),
      rest: async <T>() => [] as T,
    };
    await expect(asAccount(missing, LIVE_ACCOUNT).graphql("query Viewer { viewer { login } }", {})).rejects.toThrow(
      "no public account",
    );
  });
});

describe("knownProblems", () => {
  test("passes when every known figure matches", () => {
    expect(knownProblems({ repos: [REPO], days: knownDays })).toEqual([]);
  });

  test("names each figure that differs, and counts a missing day as zeros", () => {
    const days = knownDays.filter((d) => d.date !== "2026-12-01").map((d) => ({ ...d, releases: 0 }));
    expect(knownProblems({ repos: [REPO], days })).toEqual([
      `known input: ${KNOWN.repo} on 2026-12-01: commits is 0, expected 3`,
      `known input: ${KNOWN.repo} on 2026-12-01: prsOpened is 0, expected 3`,
      `known input: ${KNOWN.repo} on 2026-12-01: prsMerged is 0, expected 3`,
      `known input: ${KNOWN.repo} on 2026-12-03: releases is 0, expected 2`,
    ]);
  });

  test("fails when the repo wasn't collected, or was collected as private", () => {
    expect(knownProblems({ repos: [], days: knownDays })).toEqual([`known input: ${KNOWN.repo} wasn't collected`]);
    expect(knownProblems({ repos: [{ ...REPO, private: true }], days: knownDays })).toHaveLength(1);
  });

  test("a read that found nothing fails", () => {
    expect(knownProblems({ repos: [REPO], days: [] }).length).toBeGreaterThan(0);
  });
});

describe("liveCheck", () => {
  const collected = (extra: Partial<CollectResult> = {}): CollectResult => ({
    repos: [REPO],
    days: knownDays,
    followers: 7,
    terms: { unnamedOwners: [], emails: [] },
    problems: [],
    ...extra,
  });

  test("collects as the account through asAccount, and passes on the known input", async () => {
    let input: Parameters<NonNullable<Parameters<typeof liveCheck>[0]["collect"]>>[0] | undefined;
    const result = await liveCheck({
      configText: CONFIG,
      token: "t",
      now: NOW,
      client: workflowToken(),
      collect: async (given) => {
        input = given;
        return collected();
      },
    });
    expect(result.problems).toEqual([]);
    expect(result.summary).toContain("Passed");
    expect(input?.talliedOwner).toBe(LIVE_ACCOUNT);
    expect(input?.emails).toEqual([]);
    expect(input?.sources).toEqual([{ label: "s1", token: "t", ownerLogin: LIVE_ACCOUNT }]);
    const viewer = await input
      ?.clientFor?.("t")
      .graphql<{ viewer: { login: string } }>("query Viewer { viewer { login id databaseId createdAt } }", {});
    expect(viewer?.data.viewer.login).toBe(LIVE_ACCOUNT);
  });

  test("fails on a figure that differs, and the summary lists it", async () => {
    const days = knownDays.map((d) => (d.date === "2026-12-02" ? day(d.date, { ...d, commits: 0 }) : d));
    const result = await liveCheck({
      configText: CONFIG,
      token: "t",
      now: NOW,
      client: workflowToken(),
      collect: async () => collected({ days }),
    });
    expect(result.problems).toEqual([`known input: ${KNOWN.repo} on 2026-12-02: commits is 0, expected 4`]);
    expect(result.summary).toContain("Failed");
  });

  test("fails on a source's problem, before the known input is compared", async () => {
    const result = await liveCheck({
      configText: CONFIG,
      token: "t",
      now: NOW,
      client: workflowToken(),
      collect: async () => collected({ problems: ["source s1: a GraphQL query failed"] }),
    });
    expect(result.problems).toEqual(["source s1: a GraphQL query failed"]);
  });

  test("fails on a config the run can't read, without collecting", async () => {
    let called = false;
    const result = await liveCheck({
      configText: "schemaVersion: 0.0.1\n",
      token: "t",
      now: NOW,
      client: workflowToken(),
      collect: async () => {
        called = true;
        return collected();
      },
    });
    expect(result.problems.length).toBeGreaterThan(0);
    expect(called).toBe(false);
  });

  test("the summary gives counts, never a repo's name", async () => {
    const result = await liveCheck({
      configText: CONFIG,
      token: "t",
      now: NOW,
      client: workflowToken(),
      collect: async () => collected(),
    });
    expect(result.summary).toContain("Read 1 repos (1 public) and 3 repo-days.");
    expect(result.summary).not.toContain("tallied/");
  });
});
