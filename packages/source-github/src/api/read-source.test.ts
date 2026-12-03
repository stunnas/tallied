// One source read end to end against the fake GitHub, plus the repo lookups and the daily counts.
import { describe, expect, test } from "bun:test";
import { apiDays } from "./daily.ts";
import { fakeClient, fakeGithub, ME, ORG, repoNode, repoRef, searchPage } from "./fake-github.ts";
import { readElsewhere, readSource } from "./read-source.ts";
import { ownedRepos, releasesBy, repoByName, reposById } from "./repos.ts";

const NOW = new Date("2026-12-03T12:00:00Z");

function source() {
  const searches: string[] = [];
  const github = fakeGithub({
    rest: {
      "/user/repos?per_page=100&page=1": [{ private: true, owner: { id: ME.databaseId } }],
      [`/user/${ME.databaseId}`]: { login: ME.login },
    },
    graphql: {
      Viewer: () => ({ data: { viewer: ME } }),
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
      Followers: () => ({ data: { viewer: { followers: { totalCount: 14 } } } }),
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
          },
        ]);
      },
    },
  });
  return { github, searches };
}

describe("readSource", () => {
  test("reads who the source is, the owner's repos with the user's releases, and the user's activity there", async () => {
    const { github, searches } = source();
    const read = await readSource({ client: fakeClient(github), label: "s1", now: NOW });
    expect(read.identity.owner).toEqual({ login: ME.login, id: ME.id, databaseId: ME.databaseId, kind: "User" });
    expect(read.repos.map((repo) => [repo.name, repo.private, repo.stars, repo.pushedAt])).toEqual([
      ["octo-cat/public-thing", false, 5, "2026-11-01T00:00:00Z"],
      ["octo-cat/hidden-thing", true, 0, undefined],
    ]);
    expect(read.releases).toEqual([{ repo: "R_1", publishedAt: "2026-05-01T00:00:00Z", prerelease: false }]);
    expect(read.followers).toBe(14);
    expect(read.pullRequests.map((item) => item.id)).toEqual(["PR_1"]);
    expect(read.issues.map((item) => item.id)).toEqual(["I_1"]);
    expect(
      searches.every((query) => query.includes(" user:octo-cat created:2020-01-15T08:00:00Z..2026-12-03T12:00:00Z")),
    ).toBe(true);
    expect(github.requests.every((request) => request.auth === "Bearer test-token")).toBe(true);
  });

  test("counts each PR, merge, review and issue on its own day in the time zone", async () => {
    const { github } = source();
    const read = await readSource({ client: fakeClient(github), label: "s1", now: NOW });
    expect(apiDays(read, "Asia/Tokyo")).toEqual([
      { date: "2026-03-03", repo: "R_1", prsOpened: 1, prsMerged: 1, reviews: 0, issuesOpened: 0 },
      { date: "2026-04-01", repo: "R_2", prsOpened: 0, prsMerged: 0, reviews: 0, issuesOpened: 1 },
    ]);
    expect(apiDays(read, "UTC").map((day) => [day.date, day.prsOpened, day.prsMerged])).toEqual([
      ["2026-03-02", 1, 0],
      ["2026-03-03", 0, 1],
      ["2026-04-01", 0, 0],
    ]);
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
      viewer: ME,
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
    expect(days).toEqual([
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
