import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SCHEMA_VERSION } from "@tallied/core";
import {
  type Client,
  ClientError,
  type CollectInput,
  type CollectResult,
  FOLLOWERS_QUERY,
  identifySource,
  SourceError,
  VIEWER_QUERY,
} from "@tallied/source-github";

import { asAccount, KNOWN, knownProblems, LIVE_ACCOUNT, liveCheck, privateRepoAccess } from "./live-check.ts";

const NOW = new Date("2026-12-07T06:00:00Z");
const PROFILE = { login: LIVE_ACCOUNT, id: "U_live", databaseId: 4242, createdAt: "2020-01-01T00:00:00Z" };
const CONFIG_NAME = "template/tallied.yml";
const CONFIG = [
  `schemaVersion: ${SCHEMA_VERSION}`,
  "timezone: UTC",
  "sources:",
  "  - label: s1",
  "    kind: github",
  "    secret: TALLIED_SOURCE_1",
].join("\n");

/**
 * A stand-in for GitHub as the workflow's token sees it: any read of its own viewer fails, and every REST read is
 * refused with a 403, including the list of its own repos. `privateRepos` makes it a token that can list private repos.
 */
function workflowToken(seen: string[] = [], privateRepos = false): Client {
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
      seen.push(path);
      if (privateRepos && path.startsWith("/user/repos?")) return [{ private: true }] as T;
      throw new ClientError(`a REST read failed: GitHub answered 403 (${path})`, 403);
    },
  };
}

const REPO = { id: "R_tallied", name: KNOWN.repo, private: false, groups: ["all"] };

/** A row whose commit style and merge times add up to its counts, as the data file's schema requires. */
function day(
  date: string,
  figures: Partial<Record<"commits" | "prsOpened" | "prsMerged" | "releases", number>>,
  repo = REPO.id,
) {
  const commits = figures.commits ?? 0;
  const merged = figures.prsMerged ?? 0;
  return {
    date,
    repo,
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
    subjectLengths: [commits, 0, 0, 0, 0],
    ...(merged === 0 ? {} : { prMergeHours: { "1": merged } }),
  };
}

const knownDays = KNOWN.days.map(({ date, ...figures }) => day(date, figures));
const withCommits = (date: string, commits: number) =>
  knownDays.map((d) => (d.date === date ? day(d.date, { ...d, commits }) : d));

const collected = (extra: Partial<CollectResult> = {}): CollectResult => ({
  repos: [REPO],
  days: knownDays,
  followers: 7,
  terms: { unnamedOwners: [], emails: [] },
  problems: [],
  ...extra,
});

const check = (
  collect: (input: CollectInput) => Promise<CollectResult>,
  extra: { configText?: string; client?: Client } = {},
) =>
  liveCheck({
    configText: CONFIG,
    configName: CONFIG_NAME,
    token: "t",
    now: NOW,
    client: workflowToken(),
    collect,
    ...extra,
  });

describe("asAccount", () => {
  test("answers source-github's own identity reads from the account's public profile", async () => {
    const seen: string[] = [];
    const identity = await identifySource(asAccount(workflowToken(seen), LIVE_ACCOUNT), "s1", LIVE_ACCOUNT);
    expect(identity.viewer).toEqual(PROFILE);
    expect(identity.owner.login).toBe(LIVE_ACCOUNT);
    expect(seen).not.toContain("Viewer");
    expect(seen.some((read) => read.startsWith("/user/repos"))).toBe(false);
  });

  test("answers source-github's followers read, and reads the profile once", async () => {
    const seen: string[] = [];
    const client = asAccount(workflowToken(seen), LIVE_ACCOUNT);
    await client.graphql(VIEWER_QUERY, {});
    const answer = await client.graphql<{ viewer: { followers: { totalCount: number } } }>(FOLLOWERS_QUERY, {});
    expect(answer.data.viewer.followers.totalCount).toBe(7);
    expect(seen.filter((name) => name === "Account")).toHaveLength(1);
  });

  test("sends any other read to GitHub, where the workflow's token fails it", async () => {
    const client = asAccount(workflowToken(), LIVE_ACCOUNT);
    await expect(client.graphql("query Me { viewer { login } }", {})).rejects.toThrow("no user");
    await expect(client.graphql(VIEWER_QUERY.replace("createdAt", "createdAt email"), {})).rejects.toThrow("no user");
    await expect(client.rest("/user/emails")).rejects.toThrow("GitHub answered 403");
    await expect(client.rest("/user/repos?type=all")).rejects.toThrow("GitHub answered 403");
  });

  test("stops when the account has no public profile, or its read has errors", async () => {
    const answering = (answer: { data: unknown; errors: { type: string }[] }): Client => ({
      graphql: async <T>() => answer as { data: T; errors: { type: string }[] },
      rest: async <T>() => [] as T,
    });
    await expect(
      asAccount(answering({ data: { user: null }, errors: [] }), LIVE_ACCOUNT).graphql(VIEWER_QUERY, {}),
    ).rejects.toThrow("live check: the account has no public profile");
    await expect(
      asAccount(answering({ data: { user: PROFILE }, errors: [{ type: "FORBIDDEN" }] }), LIVE_ACCOUNT).graphql(
        VIEWER_QUERY,
        {},
      ),
    ).rejects.toThrow("live check: the account's public profile couldn't be read");
  });
});

/** A client whose every REST read gives `answer`, or throws it when it's an error. */
const restAnswering = (answer: unknown): Client => ({
  graphql: async <T>() => ({ data: {} as T, errors: [] }),
  rest: async <T>() => {
    if (answer instanceof Error) throw answer;
    return answer as T;
  },
});

describe("privateRepoAccess", () => {
  test("is none when GitHub refuses the token its repo list, or lists none", async () => {
    expect(await privateRepoAccess(workflowToken())).toBe("none");
    for (const status of [401, 404]) {
      expect(await privateRepoAccess(restAnswering(new ClientError("refused", status)))).toBe("none");
    }
    expect(await privateRepoAccess(restAnswering([]))).toBe("none");
  });

  test("is some when the token lists a private repo", async () => {
    expect(await privateRepoAccess(workflowToken([], true))).toBe("some");
  });

  test("is unknown when GitHub doesn't answer, fails, or answers something else", async () => {
    expect(await privateRepoAccess(restAnswering(new ClientError("GitHub answered 502", 502)))).toBe("unknown");
    expect(await privateRepoAccess(restAnswering(new ClientError("no answer from GitHub")))).toBe("unknown");
    expect(await privateRepoAccess(restAnswering(new TypeError("fetch failed")))).toBe("unknown");
    expect(await privateRepoAccess(restAnswering({ message: "odd" }))).toBe("unknown");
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

  test("ignores another repo's rows on the known days", () => {
    const other = KNOWN.days.map(({ date, ...figures }) => day(date, figures, "R_other"));
    const repos = [REPO, { ...REPO, id: "R_other", name: "x/y" }];
    expect(knownProblems({ repos, days: other })).toEqual(knownProblems({ repos: [REPO], days: [] }));
  });

  test("fails when the repo wasn't collected, or was collected as private", () => {
    const missing = [`known input: ${KNOWN.repo} wasn't collected`];
    expect(knownProblems({ repos: [], days: knownDays })).toEqual(missing);
    expect(knownProblems({ repos: [{ ...REPO, private: true }], days: knownDays })).toEqual(missing);
  });

  test("a read that found nothing fails on every non-zero figure", () => {
    const nonZero = KNOWN.days.flatMap((d) => [d.commits, d.prsOpened, d.prsMerged, d.releases]).filter((n) => n > 0);
    const problems = knownProblems({ repos: [REPO], days: [] });
    expect(problems).toHaveLength(nonZero.length);
    expect(problems[0]).toBe(`known input: ${KNOWN.repo} on 2026-12-01: commits is 0, expected 3`);
  });
});

describe("liveCheck", () => {
  test("collects as the account through asAccount, and passes on the known input", async () => {
    let input: CollectInput | undefined;
    const result = await check(async (given) => {
      input = given;
      return collected();
    });
    expect(result.problems).toEqual([]);
    expect(result.summary).toContain("Passed: the data file passed the schema and leak checks");
    expect(input?.talliedOwner).toBe(LIVE_ACCOUNT);
    expect(input?.emails).toEqual([]);
    expect(input?.sources).toEqual([{ label: "s1", token: "t", ownerLogin: LIVE_ACCOUNT }]);
    const viewer = await input?.clientFor?.("t").graphql<{ viewer: { login: string } }>(VIEWER_QUERY, {});
    expect(viewer?.data.viewer.login).toBe(LIVE_ACCOUNT);
  });

  test("runs on the template's own config, which has one source and leaves the time zone unset (UTC)", async () => {
    let input: CollectInput | undefined;
    const configText = readFileSync(resolve(import.meta.dir, "../../../template/tallied.yml"), "utf8");
    const result = await check(
      async (given) => {
        input = given;
        return collected();
      },
      { configText },
    );
    expect(result.problems).toEqual([]);
    expect(input?.sources).toHaveLength(1);
    expect(input?.config.timezone).toBeUndefined();
  });

  test("fails on a figure that differs; the summary lists it and names only the known public repo", async () => {
    const result = await check(async () => collected({ days: withCommits("2026-12-02", 0) }));
    expect(result.problems).toEqual([`known input: ${KNOWN.repo} on 2026-12-02: commits is 0, expected 4`]);
    expect(result.summary).toContain("Failed");
    expect(result.summary.match(/[\w-]+\/[\w-]+/g)).toEqual([KNOWN.repo]);
  });

  test("a source's problem stops the check before the known input is compared", async () => {
    const result = await check(async () =>
      collected({ days: withCommits("2026-12-02", 0), problems: ["source s1: a GraphQL query failed"] }),
    );
    expect(result.problems).toEqual(["source s1: a GraphQL query failed"]);
  });

  test("a read that fails is reported in the summary, not thrown", async () => {
    const failed = await check(async () => {
      throw new SourceError("source s1: GitHub answered 403");
    });
    expect(failed.problems).toEqual(["source s1: GitHub answered 403"]);
    expect(failed.summary).toContain("- source s1: GitHub answered 403");

    const unexpected = await check(async () => {
      throw new TypeError("secret detail");
    });
    expect(unexpected.problems).toEqual(["live check: collecting failed unexpectedly (TypeError)"]);
    expect(unexpected.summary).not.toContain("secret detail");

    const notAnError = await check(async () => {
      throw "secret detail";
    });
    expect(notAnError.problems).toEqual(["live check: collecting failed unexpectedly"]);
  });

  test("refuses a token that can list private repos, without collecting", async () => {
    let called = false;
    const result = await check(
      async () => {
        called = true;
        return collected();
      },
      { client: workflowToken([], true) },
    );
    expect(result.problems).toEqual([
      "live check: the token can see private repos; use one that sees public data only",
    ]);
    expect(called).toBe(false);
  });

  test("stops without collecting when GitHub doesn't say whether the token sees private repos", async () => {
    let called = false;
    const result = await check(
      async () => {
        called = true;
        return collected();
      },
      { client: restAnswering(new ClientError("GitHub answered 503", 503)) },
    );
    expect(result.problems).toEqual([
      "live check: GitHub didn't say whether the token sees private repos, so nothing was read",
    ]);
    expect(called).toBe(false);
  });

  test("fails on a private repo collected", async () => {
    const repos = [REPO, { ...REPO, id: "R_p", name: "a/b", private: true }];
    const result = await check(async () => collected({ repos }));
    expect(result.problems).toEqual(["live check: a private repo was collected; the check reads public data only"]);
  });

  test("fails on a config the run can't read, without collecting", async () => {
    let called = false;
    const result = await check(
      async () => {
        called = true;
        return collected();
      },
      { configText: "schemaVersion: 0.0.1\n" },
    );
    expect(result.problems.length).toBeGreaterThan(0);
    expect(result.problems.every((problem) => problem.startsWith(CONFIG_NAME))).toBe(true);
    expect(called).toBe(false);
  });

  test("fails when the data file doesn't read back against its schema", async () => {
    const broken = knownDays.map((d) => ({ ...d, commitHours: {} }));
    const result = await check(async () => collected({ days: broken }));
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatch(/^tallied\.json doesn't read back against its schema/);
  });

  test("the summary gives counts", async () => {
    const result = await check(async () => collected());
    expect(result.summary).toContain("Read 1 repos and 3 repo-days.");
  });
});
