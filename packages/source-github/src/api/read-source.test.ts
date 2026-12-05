// One source read end to end against the fake GitHub, plus the repo lookups and the daily counts.
import { describe, expect, test } from "bun:test";
import type { GithubPullRequest, GithubReview } from "./activity.ts";
import { type ApiDay, apiDays } from "./daily.ts";
import { fakeClient, fakeGithub, ME, ORG, repoNode, repoRef, searchPage } from "./fake-github.ts";
import { readElsewhere, readSource } from "./read-source.ts";
import { ownedRepos, releasesBy, repoByName, reposById } from "./repos.ts";

const NOW = new Date("2026-12-03T12:00:00Z");

function source(followers: unknown = { data: { user: { followers: { totalCount: 14 } } } }) {
  const searches: string[] = [];
  const github = fakeGithub({
    rest: {
      "/installation/repositories?per_page=100&page=1": { repositories: [{ owner: { id: ME.databaseId } }] },
      [`/user/${ME.databaseId}`]: { login: ME.login },
    },
    graphql: {
      User: () => ({ data: { user: ME } }),
      Owner: () => ({ data: { repositoryOwner: { __typename: "User", ...ME } } }),
      OwnedRepos: (variables) =>
        variables.after === null
          ? {
              data: {
                repositoryOwner: {
                  repositories: {
                    pageInfo: { hasNextPage: true, endCursor: "c1" },
                    nodes: [repoNode("R_1", "octo-cat/public-thing", { stargazerCount: 5 })],
                  },
                },
              },
            }
          : {
              data: {
                repositoryOwner: {
                  repositories: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    nodes: [repoNode("R_2", "octo-cat/hidden-thing", { isPrivate: true, pushedAt: null })],
                  },
                },
              },
            },
      Releases: () => ({
        data: {
          nodes: [
            {
              id: "R_1",
              releases: {
                pageInfo: { hasNextPage: false, endCursor: null },
                nodes: [
                  {
                    publishedAt: "2026-05-01T00:00:00Z",
                    isDraft: false,
                    isPrerelease: false,
                    author: { login: "octo-cat" },
                  },
                  {
                    publishedAt: "2026-05-02T00:00:00Z",
                    isDraft: false,
                    isPrerelease: false,
                    author: { login: "mona" },
                  },
                  { publishedAt: null, isDraft: true, isPrerelease: false, author: { login: "octo-cat" } },
                ],
              },
            },
            { id: "R_2", releases: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } },
          ],
        },
      }),
      Followers: () => followers,
      Search: (variables) => {
        const query = String(variables.query);
        searches.push(query);
        if (query.startsWith("is:issue")) {
          return searchPage([
            { id: "I_1", createdAt: "2026-04-01T00:00:00Z", closedAt: null, ...repoRef("R_2", ME.databaseId, true) },
          ]);
        }
        if (query.includes("reviewed-by")) return searchPage([]);
        return searchPage([
          {
            id: "PR_1",
            createdAt: "2026-03-02T23:30:00Z",
            mergedAt: "2026-03-03T01:00:00Z",
            closedAt: "2026-03-03T01:00:00Z",
            state: "MERGED",
            isDraft: false,
            additions: 1,
            deletions: 0,
            changedFiles: 1,
            ...repoRef("R_1"),
            reviews: { totalCount: 0, nodes: [] },
            comments: { totalCount: 0 },
            timelineItems: { nodes: [] },
          },
        ]);
      },
    },
  });
  return { github, searches };
}

describe("readSource", () => {
  test("reads the user's followers by the user's login, not the source owner's", async () => {
    // The App is installed on an org, so the source's owner and the user differ.
    const org = fakeGithub({
      rest: {
        "/installation/repositories?per_page=100&page=1": { repositories: [{ owner: { id: ORG.databaseId } }] },
        [`/user/${ORG.databaseId}`]: { login: ORG.login },
      },
      graphql: {
        User: () => ({ data: { user: ME } }),
        Owner: () => ({ data: { repositoryOwner: { __typename: "Organization", ...ORG } } }),
        OwnedRepos: () => ({
          data: { repositoryOwner: { repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } },
        }),
        Releases: () => ({ data: { nodes: [] } }),
        Followers: () => ({ data: { user: { followers: { totalCount: 14 } } } }),
        Search: () => searchPage([]),
      },
    });
    const read = await readSource({ client: fakeClient(org), label: "s1", userLogin: ME.login, now: NOW });
    expect(read.identity.owner.login).toBe(ORG.login);
    expect(org.requests.find((request) => request.operation === "Followers")?.variables).toEqual({ login: ME.login });
  });

  test("stops, naming the source, when GitHub no longer finds the user for the follower count", async () => {
    const { github } = source({ data: { user: null } });
    await expect(
      readSource({ client: fakeClient(github), label: "s1", userLogin: ME.login, now: NOW }),
    ).rejects.toThrow("source s1: the Tallied repo's owner wasn't found");
  });

  test("reads who the source is, the owner's repos with the user's releases, and the user's activity there", async () => {
    const { github, searches } = source();
    const read = await readSource({ client: fakeClient(github), label: "s1", userLogin: ME.login, now: NOW });
    expect(read.identity.owner).toEqual({ login: ME.login, id: ME.id, databaseId: ME.databaseId, kind: "User" });
    expect(read.repos.map((repo) => [repo.name, repo.private, repo.stars, repo.pushedAt])).toEqual([
      ["octo-cat/public-thing", false, 5, "2026-11-01T00:00:00Z"],
      ["octo-cat/hidden-thing", true, 0, undefined],
    ]);
    expect(read.releases).toEqual([{ repo: "R_1", publishedAt: "2026-05-01T00:00:00Z", prerelease: false }]);
    expect(read.followers).toBe(14);
    expect(github.requests.find((request) => request.operation === "Followers")?.variables).toEqual({
      login: ME.login,
    });
    expect(read.pullRequests.map((item) => item.id)).toEqual(["PR_1"]);
    expect(read.issues.map((item) => item.id)).toEqual(["I_1"]);
    expect(
      searches.every((query) => query.includes(" user:octo-cat created:2020-01-15T08:00:00Z..2026-12-03T12:00:00Z")),
    ).toBe(true);
    expect(github.requests.every((request) => request.auth === "Bearer test-token")).toBe(true);
  });

  test("counts each PR, merge, review and issue on its own day in the time zone", async () => {
    const { github } = source();
    const read = await readSource({ client: fakeClient(github), label: "s1", userLogin: ME.login, now: NOW });
    expect(apiDays(read, "Asia/Tokyo").map(countsOf)).toEqual([
      { date: "2026-03-03", repo: "R_1", prsOpened: 1, prsMerged: 1, reviews: 0, issuesOpened: 0 },
      { date: "2026-04-01", repo: "R_2", prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 1 },
      { date: "2026-05-01", repo: "R_1", prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0 },
    ]);
    // The user's release on 1 May is counted; mona's on the 2nd and the draft aren't.
    expect(apiDays(read, "Asia/Tokyo").filter((day) => day.releases !== undefined)).toMatchObject([
      { date: "2026-05-01", repo: "R_1", releases: 1 },
    ]);
    expect(apiDays(read, "UTC").map((day) => [day.date, day.prsOpened, day.prsMerged])).toEqual([
      ["2026-03-02", 1, 0],
      ["2026-03-03", 0, 1],
      ["2026-04-01", 0, 0],
      ["2026-05-01", 0, 0],
    ]);
    // PR_1, of 1 line, opened at 23:30 and merged 90 minutes later: in Tokyo both on the 3rd; in UTC its size on the
    // 2nd, the day it opened, and its merge time on the 3rd.
    expect(apiDays(read, "Asia/Tokyo")[0]).toMatchObject({ prSizes: [1, 0, 0, 0, 0, 0], prMergeHours: { "1": 1 } });
    const utc = apiDays(read, "UTC");
    expect(utc[0]).toMatchObject({ date: "2026-03-02", prSizes: [1, 0, 0, 0, 0, 0] });
    expect(utc[0]).not.toHaveProperty("prMergeHours");
    expect(utc[1]).toMatchObject({ date: "2026-03-03", prMergeHours: { "1": 1 } });
    expect(utc[1]).not.toHaveProperty("prSizes");
  });
});

describe("readElsewhere", () => {
  test("leaves out every source owner, and looks up the repos it found", async () => {
    const searches: string[] = [];
    const lookedUp: string[] = [];
    const github = fakeGithub({
      graphql: {
        Search: (variables) => {
          searches.push(String(variables.query));
          return String(variables.query).startsWith("is:issue")
            ? searchPage([
                { id: "I_5", createdAt: "2026-04-01T00:00:00Z", closedAt: null, ...repoRef("R_9", 77) },
                { id: "I_6", createdAt: "2026-04-02T00:00:00Z", closedAt: null, ...repoRef("R_9", 77) },
              ])
            : searchPage([]);
        },
        ReposById: (variables) => {
          lookedUp.push(...(variables.ids as string[]));
          return {
            data: {
              nodes: (variables.ids as string[]).map((id) => ({
                __typename: "Repository",
                ...repoNode(id, "someone/else"),
              })),
            },
          };
        },
      },
    });
    const identity = {
      user: ME,
      owner: { login: ME.login, id: ME.id, databaseId: ME.databaseId, kind: "User" as const },
    };
    const owners = [
      identity.owner,
      { login: ORG.login, id: ORG.id, databaseId: ORG.databaseId, kind: "Organization" as const },
    ];
    const read = await readElsewhere(fakeClient(github), "s1", identity, owners, NOW);
    expect(read.repos.map((repo) => repo.id)).toEqual(["R_9"]);
    expect(lookedUp).toEqual(["R_9"]);
    expect(searches.every((query) => query.includes("-user:octo-cat -org:acme-labs"))).toBe(true);
  });
});

describe("repo lookups", () => {
  test("by node ID, 100 at a time, leaving out what the token can't see", async () => {
    const batches: number[] = [];
    const github = fakeGithub({
      graphql: {
        ReposById: (variables) => {
          const ids = variables.ids as string[];
          batches.push(ids.length);
          // GitHub answers null for a node the token can't see, with a NOT_FOUND error beside it.
          const missing = ids.indexOf("R_7");
          return {
            data: {
              nodes: ids.map((id) => (id === "R_7" ? null : { __typename: "Repository", ...repoNode(id, "a/b") })),
            },
            errors: missing === -1 ? [] : [{ type: "NOT_FOUND", path: ["nodes", missing] }],
          };
        },
      },
    });
    const ids = Array.from({ length: 150 }, (_, i) => `R_${i}`);
    const repos = await reposById(fakeClient(github), "s1", ids);
    expect(batches).toEqual([100, 50]);
    expect(repos).toHaveLength(149);
  });

  test("by owner/name, or undefined when the token can't see it", async () => {
    const github = fakeGithub({
      graphql: {
        RepoByName: (variables) =>
          variables.name === "real"
            ? { data: { repository: repoNode("R_3", "octo-cat/real", { isPrivate: true }) } }
            : { data: { repository: null }, errors: [{ type: "NOT_FOUND", path: ["repository"] }] },
      },
    });
    const client = fakeClient(github);
    expect((await repoByName(client, "s1", "octo-cat/real"))?.private).toBe(true);
    expect(await repoByName(client, "s1", "octo-cat/missing")).toBeUndefined();
    expect(await repoByName(client, "s1", "not-a-name")).toBeUndefined();
  });

  test("reads every page of a repo's releases", async () => {
    const release = (day: string) => ({
      publishedAt: `2026-0${day}T00:00:00Z`,
      isDraft: false,
      isPrerelease: true,
      author: { login: "OCTO-CAT" },
    });
    const github = fakeGithub({
      graphql: {
        Releases: () => ({
          data: {
            nodes: [
              { id: "R_1", releases: { pageInfo: { hasNextPage: true, endCursor: "c" }, nodes: [release("1-01")] } },
            ],
          },
        }),
        MoreReleases: () => ({
          data: { node: { releases: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [release("2-01")] } } },
        }),
      },
    });
    const releases = await releasesBy(fakeClient(github), "s1", ["R_1"], "octo-cat");
    expect(releases.map((item) => item.publishedAt)).toEqual(["2026-01-01T00:00:00Z", "2026-02-01T00:00:00Z"]);
  });
});

/** A daily row's counts alone, for the tests about counting; the PR flow figures have their own. */
function countsOf(day: ApiDay) {
  const { date, repo, prsOpened, prsMerged, reviews, issuesOpened } = day;
  return { date, repo, prsOpened, prsMerged, reviews, issuesOpened };
}

describe("apiDays", () => {
  const ref = (repo: string) => ({ repo, repoPrivate: false, ownerDatabaseId: ME.databaseId });
  test("counts reviews too, orders repos on the same day by node ID, and skips a time that won't parse", () => {
    const days = apiDays(
      {
        pullRequests: [],
        reviews: [
          {
            ...ref("R_b"),
            pullRequest: "PR_1",
            submittedAt: "2026-03-02T10:00:00Z",
            state: "APPROVED",
            comments: 0,
            pullRequestReadyAt: "2026-03-01T00:00:00Z",
          },
          {
            ...ref("R_a"),
            pullRequest: "PR_2",
            submittedAt: "2026-03-02T11:00:00Z",
            state: "COMMENTED",
            comments: 2,
            pullRequestReadyAt: "2026-03-01T00:00:00Z",
          },
          {
            ...ref("R_a"),
            pullRequest: "PR_2",
            submittedAt: "2026-03-02T12:00:00Z",
            state: "APPROVED",
            comments: 0,
            pullRequestReadyAt: "2026-03-01T00:00:00Z",
          },
        ],
        issues: [{ ...ref("R_a"), id: "I_1", createdAt: "not a time", closedAt: undefined }],
      },
      "UTC",
    );
    expect(days.map(countsOf)).toEqual([
      { date: "2026-03-02", repo: "R_a", prsOpened: 0, prsMerged: 0, reviews: 2, issuesOpened: 0 },
      { date: "2026-03-02", repo: "R_b", prsOpened: 0, prsMerged: 0, reviews: 1, issuesOpened: 0 },
    ]);
  });
});

describe("repo list edges", () => {
  test("fails when the owner isn't found, or has more repos than a read lists", async () => {
    const gone = fakeGithub({
      graphql: {
        OwnedRepos: () => ({
          data: { repositoryOwner: null },
          errors: [{ type: "NOT_FOUND", path: ["repositoryOwner"] }],
        }),
      },
    });
    await expect(ownedRepos(fakeClient(gone), "s1", "octo-cat")).rejects.toThrow("source s1: the owner wasn't found");
    const endless = fakeGithub({
      graphql: {
        OwnedRepos: () => ({
          data: { repositoryOwner: { repositories: { pageInfo: { hasNextPage: true, endCursor: "c" }, nodes: [] } } },
        }),
      },
    });
    await expect(ownedRepos(fakeClient(endless), "s1", "octo-cat")).rejects.toThrow("more repos than a read lists");
  });

  test("leaves out a repo deleted before its releases are read, and keeps the others'", async () => {
    const github = fakeGithub({
      graphql: {
        Releases: () => ({
          data: {
            nodes: [
              {
                id: "R_1",
                releases: {
                  pageInfo: { hasNextPage: false, endCursor: null },
                  nodes: [
                    {
                      publishedAt: "2026-01-01T00:00:00Z",
                      isDraft: false,
                      isPrerelease: false,
                      author: { login: "octo-cat" },
                    },
                  ],
                },
              },
              null,
            ],
          },
          errors: [{ type: "NOT_FOUND", path: ["nodes", 1] }],
        }),
      },
    });
    const releases = await releasesBy(fakeClient(github), "s1", ["R_1", "R_2"], "octo-cat");
    expect(releases).toEqual([{ repo: "R_1", publishedAt: "2026-01-01T00:00:00Z", prerelease: false }]);
  });

  test("keeps the releases already read from a repo deleted between pages", async () => {
    const github = fakeGithub({
      graphql: {
        Releases: () => ({
          data: {
            nodes: [
              {
                id: "R_1",
                releases: {
                  pageInfo: { hasNextPage: true, endCursor: "c" },
                  nodes: [
                    {
                      publishedAt: "2026-01-01T00:00:00Z",
                      isDraft: false,
                      isPrerelease: false,
                      author: { login: "octo-cat" },
                    },
                  ],
                },
              },
            ],
          },
        }),
        MoreReleases: () => ({ data: { node: null }, errors: [{ type: "NOT_FOUND", path: ["node"] }] }),
      },
    });
    const releases = await releasesBy(fakeClient(github), "s1", ["R_1"], "octo-cat");
    expect(releases.map((item) => item.publishedAt)).toEqual(["2026-01-01T00:00:00Z"]);
  });

  test("fails when a repo has more releases than a read lists", async () => {
    const page = { pageInfo: { hasNextPage: true, endCursor: "c" }, nodes: [] };
    const github = fakeGithub({
      graphql: {
        Releases: () => ({ data: { nodes: [{ id: "R_1", releases: page }] } }),
        MoreReleases: () => ({ data: { node: { releases: page } } }),
      },
    });
    await expect(releasesBy(fakeClient(github), "s1", ["R_1"], "octo-cat")).rejects.toThrow(
      "a repo has more releases than a read lists",
    );
  });

  test("counts a repo GitHub doesn't plainly mark public as private", async () => {
    const node = { __typename: "Repository", ...repoNode("R_5", "a/b"), isPrivate: undefined };
    const github = fakeGithub({ graphql: { ReposById: () => ({ data: { nodes: [node] } }) } });
    expect((await reposById(fakeClient(github), "s1", ["R_5"]))[0]?.private).toBe(true);
  });

  test("fails on an error other than NOT_FOUND sent with a lookup", async () => {
    const github = fakeGithub({
      graphql: { ReposById: () => ({ data: { nodes: [null] }, errors: [{ type: "FORBIDDEN", path: ["nodes", 0] }] }) },
    });
    await expect(reposById(fakeClient(github), "s1", ["R_5"])).rejects.toThrow("GitHub returned FORBIDDEN");
  });
});

describe("apiDays' PR flow and review figures", () => {
  const ref = { repo: "R_1", repoPrivate: false, ownerDatabaseId: ME.databaseId };
  const pr = (id: string, extra: Partial<GithubPullRequest>): GithubPullRequest => ({
    ...ref,
    id,
    createdAt: "2026-03-02T10:00:00Z",
    readyAt: "2026-03-02T10:00:00Z",
    mergedAt: undefined,
    closedAt: undefined,
    state: "OPEN",
    draft: false,
    additions: 0,
    deletions: 0,
    changedFiles: 0,
    firstReviewAt: undefined,
    reviews: 0,
    comments: 0,
    ...extra,
  });
  const review = (
    pullRequest: string,
    submittedAt: string,
    state: GithubReview["state"],
    extra: Partial<GithubReview> = {},
  ) => ({
    ...ref,
    pullRequest,
    submittedAt,
    state,
    comments: 0,
    pullRequestReadyAt: "2026-03-01T00:00:00Z",
    ...extra,
  });
  const days = apiDays(
    {
      pullRequests: [
        // A: 35 lines, merged 2.5 hours after opening, first reviewed an hour after.
        pr("A", {
          state: "MERGED",
          mergedAt: "2026-03-02T12:30:00Z",
          closedAt: "2026-03-02T12:30:00Z",
          additions: 30,
          deletions: 5,
          firstReviewAt: "2026-03-02T11:00:00Z",
        }),
        // B: no lines, out of draft on the 3rd, reviewed while still a draft, closed unmerged on the 4th.
        pr("B", {
          createdAt: "2026-03-02T09:00:00Z",
          readyAt: "2026-03-03T09:00:00Z",
          state: "CLOSED",
          closedAt: "2026-03-04T09:00:00Z",
          firstReviewAt: "2026-03-03T08:00:00Z",
        }),
        // C: an import-sized PR, still open.
        pr("C", { createdAt: "2026-03-04T09:00:00Z", readyAt: "2026-03-04T09:00:00Z", additions: 6000 }),
      ],
      reviews: [
        // X, ready on the 1st: a comment review 34 hours later is timed; the approval after it isn't.
        review("X", "2026-03-02T13:00:00Z", "APPROVED"),
        review("X", "2026-03-02T10:00:00Z", "COMMENTED", { comments: 3 }),
        // Y, ready at noon on the 2nd: changes requested half an hour later, a dismissed review on the 5th.
        review("Y", "2026-03-02T12:30:00Z", "CHANGES_REQUESTED", {
          comments: 1,
          pullRequestReadyAt: "2026-03-02T12:00:00Z",
        }),
        review("Y", "2026-03-05T09:00:00Z", "DISMISSED", { pullRequestReadyAt: "2026-03-02T12:00:00Z" }),
      ],
      issues: [],
    },
    "UTC",
  );

  test("puts each figure on the day of the event it ends with", () => {
    expect(days).toEqual([
      {
        date: "2026-03-02",
        repo: "R_1",
        prsOpened: 2,
        prsMerged: 1,
        reviews: 3,
        issuesOpened: 0,
        prSizes: [0, 1, 0, 0, 0, 0],
        prMergeHours: { "1": 1 },
        prFirstReviewHours: { "1": 1 },
        reviewOutcomes: { approved: 1, commented: 1, changesRequested: 1 },
        reviewComments: 4,
        reviewResponseHours: { "3": 1, "0": 1 },
      },
      // B's review came an hour before it left draft: the first bin.
      {
        date: "2026-03-03",
        repo: "R_1",
        prsOpened: 0,
        prsMerged: 0,
        reviews: 0,
        issuesOpened: 0,
        prFirstReviewHours: { "0": 1 },
      },
      {
        date: "2026-03-04",
        repo: "R_1",
        prsOpened: 1,
        prsMerged: 0,
        reviews: 0,
        issuesOpened: 0,
        prsClosed: 1,
        prSizes: [0, 0, 0, 0, 0, 1],
      },
      {
        date: "2026-03-05",
        repo: "R_1",
        prsOpened: 0,
        prsMerged: 0,
        reviews: 1,
        issuesOpened: 0,
        reviewOutcomes: { dismissed: 1 },
      },
    ]);
  });

  test("times only one of two reviews of a PR made at the same moment", () => {
    const same = apiDays(
      {
        pullRequests: [],
        reviews: [review("Z", "2026-03-02T10:00:00Z", "COMMENTED"), review("Z", "2026-03-02T10:00:00Z", "APPROVED")],
        issues: [],
      },
      "UTC",
    );
    expect(same).toMatchObject([{ reviews: 2, reviewResponseHours: { "3": 1 } }]);
  });

  test("skips a merge whose PR's opening won't parse, and never takes a review that won't parse as the first", () => {
    const broken = apiDays(
      {
        pullRequests: [pr("D", { createdAt: "not a time", state: "MERGED", mergedAt: "2026-03-02T12:00:00Z" })],
        reviews: [review("W", "not a time", "COMMENTED"), review("W", "2026-03-02T11:00:00Z", "APPROVED")],
        issues: [],
      },
      "UTC",
    );
    // No merge counted, so no merge time owed; the valid review of W is its first, 35 hours after W was ready.
    expect(broken).toEqual([
      {
        date: "2026-03-02",
        repo: "R_1",
        prsOpened: 0,
        prsMerged: 0,
        reviews: 1,
        issuesOpened: 0,
        reviewOutcomes: { approved: 1 },
        reviewResponseHours: { "3": 1 },
      },
    ]);
  });

  test("counts two of the user's releases on one day, and skips a release whose time won't parse", () => {
    const release = (publishedAt: string) => ({ repo: "R_1", publishedAt, prerelease: false });
    const counted = apiDays(
      {
        pullRequests: [],
        reviews: [],
        issues: [],
        releases: [release("2026-03-02T09:00:00Z"), release("2026-03-02T18:00:00Z"), release("not a time")],
      },
      "UTC",
    );
    expect(counted).toEqual([
      { date: "2026-03-02", repo: "R_1", prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 0, releases: 2 },
    ]);
  });
});
