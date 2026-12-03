import { describe, expect, test } from "bun:test";
import { issues, pullRequests, type ReadOptions, reviews, searchQuery } from "./activity.ts";
import { fakeClient, fakeGithub, ME, ORG, repoRef, searchPage } from "./fake-github.ts";

const SPAN = { from: new Date("2026-01-01T00:00:00Z"), to: new Date("2026-12-03T12:00:00Z") };
const MINE: ReadOptions = { login: ME.login, scope: { owner: { login: ME.login, kind: "User" } }, ...SPAN };

const pr = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  createdAt: "2026-03-02T10:00:00Z",
  mergedAt: "2026-03-03T09:00:00Z",
  closedAt: "2026-03-03T09:00:00Z",
  state: "MERGED",
  isDraft: false,
  additions: 40,
  deletions: 4,
  changedFiles: 3,
  ...repoRef("R_1"),
  reviews: { totalCount: 0, nodes: [] },
  comments: { totalCount: 2 },
  timelineItems: { nodes: [] },
  title: "a title that must never be kept",
  ...extra,
});

describe("searchQuery", () => {
  test("reads one owner's repos with user: or org:", () => {
    expect(searchQuery("s1", "is:pr", `author:${ME.login}`, MINE, SPAN.from, SPAN.to)).toBe(
      "is:pr author:octo-cat user:octo-cat created:2026-01-01T00:00:00Z..2026-12-03T12:00:00Z",
    );
    const org: ReadOptions = { ...MINE, scope: { owner: { login: ORG.login, kind: "Organization" } } };
    expect(searchQuery("s1", "is:issue", `author:${ME.login}`, org, SPAN.from, SPAN.to)).toContain(" org:acme-labs ");
  });

  test("leaves out every source owner when reading elsewhere", () => {
    const elsewhere: ReadOptions = {
      ...MINE,
      scope: {
        exceptOwners: [
          { login: ME.login, kind: "User" },
          { login: ORG.login, kind: "Organization" },
        ],
      },
    };
    expect(searchQuery("s1", "is:pr", `author:${ME.login}`, elsewhere, SPAN.from, SPAN.to)).toBe(
      "is:pr author:octo-cat -user:octo-cat -org:acme-labs created:2026-01-01T00:00:00Z..2026-12-03T12:00:00Z",
    );
  });

  test("refuses a login that could change the query", () => {
    const bad: ReadOptions = { ...MINE, scope: { owner: { login: "x repo:other/thing", kind: "User" } } };
    expect(() => searchQuery("s1", "is:pr", "author:x", bad, SPAN.from, SPAN.to)).toThrow(
      "source s1: a login in a search isn't a GitHub login",
    );
  });
});

describe("pullRequests", () => {
  test("keeps times, sizes and counts, the repo and its privacy, and no title", async () => {
    const github = fakeGithub({
      graphql: {
        Search: () =>
          searchPage([
            pr("PR_1", {
              reviews: {
                totalCount: 3,
                nodes: [
                  { submittedAt: "2026-03-02T11:00:00Z", author: { login: "Octo-Cat" } },
                  { submittedAt: "2026-03-02T12:00:00Z", author: { login: "mona" } },
                ],
              },
            }),
          ]),
      },
    });
    expect(await pullRequests(fakeClient(github), "s1", MINE)).toEqual([
      {
        repo: "R_1",
        repoPrivate: false,
        ownerDatabaseId: ME.databaseId,
        id: "PR_1",
        createdAt: "2026-03-02T10:00:00Z",
        mergedAt: "2026-03-03T09:00:00Z",
        closedAt: "2026-03-03T09:00:00Z",
        state: "MERGED",
        draft: false,
        additions: 40,
        deletions: 4,
        changedFiles: 3,
        readyAt: "2026-03-02T10:00:00Z",
        firstReviewAt: "2026-03-02T12:00:00Z",
        reviews: 3,
        comments: 2,
      },
    ]);
  });

  test("takes a PR's last ready-for-review time as when it became ready, and its opening otherwise", async () => {
    const github = fakeGithub({
      graphql: {
        Search: () =>
          searchPage([
            pr("PR_1", { isDraft: true, timelineItems: { nodes: [null, { createdAt: "2026-03-05T08:00:00Z" }] } }),
            pr("PR_2"),
            pr("PR_3", { isDraft: true }),
          ]),
      },
    });
    const read = await pullRequests(fakeClient(github), "s1", MINE);
    // PR_3 is a draft never marked ready: it's timed from its opening.
    expect(read.map((p) => [p.id, p.draft, p.readyAt])).toEqual([
      ["PR_1", true, "2026-03-05T08:00:00Z"],
      ["PR_2", false, "2026-03-02T10:00:00Z"],
      ["PR_3", true, "2026-03-02T10:00:00Z"],
    ]);
  });

  test("reads every page, and each PR once", async () => {
    const github = fakeGithub({
      graphql: {
        Search: (variables) =>
          variables.after === null
            ? searchPage([pr("PR_1"), pr("PR_2")], 3, "c1")
            : searchPage([pr("PR_2"), pr("PR_3")], 3),
      },
    });
    const result = await pullRequests(fakeClient(github), "s1", MINE);
    expect(result.map((item) => item.id)).toEqual(["PR_1", "PR_2", "PR_3"]);
  });

  test("halves a window with more than 1,000 results until each fits", async () => {
    const queries: string[] = [];
    const github = fakeGithub({
      graphql: {
        Search: (variables) => {
          const query = String(variables.query);
          queries.push(query);
          return queries.length === 1 ? searchPage([], 1500) : searchPage([pr(`PR_${queries.length}`)]);
        },
      },
    });
    const result = await pullRequests(fakeClient(github), "s1", MINE);
    expect(result).toHaveLength(2);
    const ranges = queries.map((query) => /created:(\S+)/.exec(query)?.[1]);
    expect(ranges).toEqual([
      "2026-01-01T00:00:00Z..2026-12-03T12:00:00Z",
      "2026-01-01T00:00:00Z..2026-06-18T06:00:00Z",
      "2026-06-18T06:00:01Z..2026-12-03T12:00:00Z",
    ]);
  });

  test("fails rather than leave results out when one hour has more than 1,000", async () => {
    const github = fakeGithub({ graphql: { Search: () => searchPage([], 5000) } });
    const hour: ReadOptions = { ...MINE, from: new Date("2026-03-02T10:00:00Z"), to: new Date("2026-03-02T11:00:00Z") };
    await expect(pullRequests(fakeClient(github), "s1", hour)).rejects.toThrow(
      "source s1: more than 1000 results in one hour",
    );
  });
});

describe("reviews", () => {
  const reviewed = (author: string, reviewNodes: unknown[], ready: unknown[] = []) => ({
    id: "PR_9",
    createdAt: "2026-03-01T08:00:00Z",
    author: { login: author },
    ...repoRef("R_2", ORG.databaseId, true),
    reviews: { nodes: reviewNodes },
    timelineItems: { nodes: ready },
  });

  test("keeps each of the user's reviews on someone else's PR, timed from when it was ready", async () => {
    const github = fakeGithub({
      graphql: {
        Search: () =>
          searchPage([
            reviewed(
              "mona",
              [
                { submittedAt: "2026-03-02T09:00:00Z", state: "CHANGES_REQUESTED", comments: { totalCount: 4 } },
                { submittedAt: "2026-03-02T15:00:00Z", state: "APPROVED", comments: { totalCount: 0 } },
                { submittedAt: null, state: "PENDING", comments: { totalCount: 1 } },
              ],
              [{ createdAt: "2026-03-01T20:00:00Z" }],
            ),
            reviewed("octo-cat", [
              { submittedAt: "2026-03-02T09:00:00Z", state: "COMMENTED", comments: { totalCount: 1 } },
            ]),
          ]),
      },
    });
    const result = await reviews(fakeClient(github), "s1", MINE);
    expect(result).toEqual([
      {
        repo: "R_2",
        repoPrivate: true,
        ownerDatabaseId: ORG.databaseId,
        pullRequest: "PR_9",
        submittedAt: "2026-03-02T09:00:00Z",
        state: "CHANGES_REQUESTED",
        comments: 4,
        pullRequestReadyAt: "2026-03-01T20:00:00Z",
      },
      {
        repo: "R_2",
        repoPrivate: true,
        ownerDatabaseId: ORG.databaseId,
        pullRequest: "PR_9",
        submittedAt: "2026-03-02T15:00:00Z",
        state: "APPROVED",
        comments: 0,
        pullRequestReadyAt: "2026-03-01T20:00:00Z",
      },
    ]);
    expect(String(github.requests[0]?.variables?.query)).toContain("reviewed-by:octo-cat -author:octo-cat");
  });
});

describe("issues", () => {
  test("keeps when each was opened and closed", async () => {
    const github = fakeGithub({
      graphql: {
        Search: () =>
          searchPage([
            { id: "I_1", createdAt: "2026-04-01T00:00:00Z", closedAt: null, title: "secret", ...repoRef("R_1") },
          ]),
      },
    });
    expect(await issues(fakeClient(github), "s1", MINE)).toEqual([
      {
        repo: "R_1",
        repoPrivate: false,
        ownerDatabaseId: ME.databaseId,
        id: "I_1",
        createdAt: "2026-04-01T00:00:00Z",
        closedAt: undefined,
      },
    ]);
  });
});

describe("search's edges", () => {
  test("fails on an error GitHub sends with a page of results, rather than count short", async () => {
    const github = fakeGithub({
      graphql: { Search: () => ({ ...searchPage([pr("PR_1")]), errors: [{ type: "FORBIDDEN" }] }) },
    });
    await expect(pullRequests(fakeClient(github), "s1", MINE)).rejects.toThrow(
      "source s1: a GraphQL query failed: GitHub returned FORBIDDEN",
    );
  });

  test("skips empty results, and fails on a search that keeps giving pages", async () => {
    const skipped = fakeGithub({ graphql: { Search: () => searchPage([null, pr("PR_1")]) } });
    expect((await pullRequests(fakeClient(skipped), "s1", MINE)).map((item) => item.id)).toEqual(["PR_1"]);
    let page = 0;
    const endless = fakeGithub({ graphql: { Search: () => searchPage([pr(`PR_${page}`)], 900, `c${page++}`) } });
    await expect(pullRequests(fakeClient(endless), "s1", MINE)).rejects.toThrow(
      "source s1: a search kept giving more pages",
    );
  });

  test("names the source when a scope's owner login isn't a login", async () => {
    const bad: ReadOptions = { ...MINE, scope: { owner: { login: "octo--cat", kind: "User" } } };
    await expect(pullRequests(fakeClient(fakeGithub({})), "s2", bad)).rejects.toThrow(
      "source s2: a login in a search isn't a GitHub login",
    );
  });

  test("counts a result GitHub doesn't plainly mark public as private", async () => {
    const node = pr("PR_1", { repository: { id: "R_1", owner: { databaseId: ME.databaseId } } });
    const github = fakeGithub({ graphql: { Search: () => searchPage([node]) } });
    expect((await pullRequests(fakeClient(github), "s1", MINE))[0]?.repoPrivate).toBe(true);
  });

  test("times a review from when the PR was opened when it was never marked ready, and skips unknown states", async () => {
    const github = fakeGithub({
      graphql: {
        Search: () =>
          searchPage([
            {
              id: "PR_8",
              createdAt: "2026-03-01T08:00:00Z",
              author: { login: "mona" },
              ...repoRef("R_2"),
              reviews: {
                nodes: [
                  { submittedAt: "2026-03-01T09:00:00Z", state: "COMMENTED", comments: { totalCount: 1 } },
                  { submittedAt: "2026-03-01T10:00:00Z", state: "PENDING", comments: { totalCount: 1 } },
                ],
              },
              timelineItems: { nodes: [] },
            },
          ]),
      },
    });
    const result = await reviews(fakeClient(github), "s1", MINE);
    expect(result.map((review) => [review.state, review.pullRequestReadyAt])).toEqual([
      ["COMMENTED", "2026-03-01T08:00:00Z"],
    ]);
  });

  test.each([
    ["an error with no type", [{ message: "something" }], "GitHub returned UNKNOWN", []],
    [
      "a RATE_LIMITED error that still comes with data",
      [{ type: "RATE_LIMITED" }],
      "GitHub returned RATE_LIMITED",
      [60_000, 120_000, 180_000],
    ],
  ])("refuses %s", async (_, errors, message, waits) => {
    const queue = Array.from({ length: 5 }, () => ({ body: { ...searchPage([pr("PR_1")]), errors } }));
    const github = fakeGithub({ queue });
    await expect(pullRequests(fakeClient(github), "s1", MINE)).rejects.toThrow(new RegExp(`${message}$`));
    expect(github.waits).toEqual(waits);
  });
});
