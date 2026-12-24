// The collect step end to end against a fake GitHub per token and a stand-in for git, then the leak test on what core
// publishes from it.
import { describe, expect, test } from "bun:test";
import { type Collected, leakTest, publish, resolveConfig, SCHEMA_VERSION } from "@tallied/core";
import type { Client } from "./api/client.ts";
import { ClientError } from "./api/client.ts";
import { pastYearUtcDays } from "./api/elsewhere.ts";
import { fakeClient, fakeGithub, ME, ORG, repoNode, repoRef, searchPage } from "./api/fake-github.ts";
import { type CollectInput, collect, type SourceToken } from "./collect.ts";
import type { LogCommit } from "./git/log.ts";
import type { ReadRepoInput } from "./git/read-repo.ts";

const NOW = new Date("2026-12-03T12:00:00Z");
const MY_EMAIL = "octo@example.com";
/** A commit GitHub attributes to the user, from an address the run isn't given. */
const ATTRIBUTED_SHA = "a9".padEnd(40, "0");

const REPOS = {
  tool: repoNode("R_tool", "octo-cat/tool", { databaseId: 700001, stargazerCount: 12, forkCount: 2 }),
  plan: repoNode("R_plan", "octo-cat/secret-plan", { isPrivate: true, databaseId: 700002 }),
  fork: repoNode("R_fork", "octo-cat/someones-fork", { isFork: true, databaseId: 700003 }),
  empty: repoNode("R_empty", "octo-cat/nothing-yet", { isEmpty: true, databaseId: 700004 }),
  client: repoNode("R_client", "acme-labs/client-app", { isPrivate: true, databaseId: 700005 }),
  lib: { ...repoNode("R_lib", "someone/lib", { databaseId: 700006 }), owner: { id: "U_someone", databaseId: 77 } },
  thing: { ...repoNode("R_thing", "other/thing", { databaseId: 700007 }), owner: { id: "U_other", databaseId: 78 } },
  openTool: repoNode("R_open", "acme-labs/open-tool", { databaseId: 700008 }),
  hidden: { ...repoNode("R_hidden", "third/party", { databaseId: 700009 }), owner: { id: "U_third", databaseId: 79 } },
};
const release = (publishedAt: string, login: string, isPrerelease = false) => ({
  publishedAt,
  isDraft: false,
  isPrerelease,
  author: { login },
});
const RELEASES: Record<string, object[]> = {
  R_tool: [
    release("2026-03-02T15:00:00Z", ME.login),
    release("2026-03-03T15:00:00Z", "mona"),
    release("2026-03-05T09:00:00Z", ME.login, true),
  ],
  R_fork: [release("2026-03-02T15:00:00Z", ME.login)],
};
const BY_ID = new Map(Object.values(REPOS).map((repo) => [repo.id, repo] as const));

const pr = (id: string, repo: string, ownerId: number, extra: Record<string, unknown> = {}) => ({
  id,
  createdAt: "2026-03-02T10:00:00Z",
  mergedAt: "2026-03-02T12:00:00Z",
  closedAt: "2026-03-02T12:00:00Z",
  state: "MERGED",
  isDraft: false,
  additions: 3,
  deletions: 1,
  changedFiles: 1,
  ...repoRef(repo, ownerId, repo === "R_plan" || repo === "R_client"),
  reviews: { totalCount: 0, nodes: [] },
  comments: { totalCount: 0 },
  timelineItems: { nodes: [] },
  ...extra,
});

/** An Elsewhere answer giving every day asked for `count`. */
function elsewhereAnswer(variables: Record<string, unknown>, count: number) {
  const user: Record<string, { restrictedContributionsCount: number }> = {};
  for (const key of Object.keys(variables).filter((k) => k.startsWith("f"))) {
    user[`d${key.slice(1)}`] = { restrictedContributionsCount: count };
  }
  return { data: { user } };
}

/** A client that answers the Elsewhere query with `answer`, and every other query as `client` does. */
function answeringElsewhere(
  client: ReturnType<typeof fakeClient>,
  answer: (variables: Record<string, unknown>) => unknown,
) {
  return {
    ...client,
    graphql: (query: string, variables: Record<string, unknown>) =>
      query.startsWith("query Elsewhere")
        ? Promise.resolve({ errors: [], ...(answer(variables) as object) } as never)
        : client.graphql(query, variables),
  } as ReturnType<typeof fakeClient>;
}

/** A fake GitHub as one source's token sees it. */
function github(
  owner: { login: string; id: string; databaseId: number },
  kind: "User" | "Organization",
  repos: object[],
  user = ME,
  unseen: readonly string[] = [],
) {
  return fakeGithub({
    rest: {
      "/installation/repositories?per_page=100&page=1": { repositories: [{ owner: { id: owner.databaseId } }] },
      [`/user/${owner.databaseId}`]: { login: owner.login },
    },
    graphql: {
      User: () => ({ data: { user } }),
      Owner: () => ({ data: { repositoryOwner: { __typename: kind, ...owner } } }),
      OwnedRepos: () => ({
        data: {
          repositoryOwner: { repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: repos } },
        },
      }),
      // octo-cat/tool has the user's release on 2 March, a prerelease on the 5th and someone else's on the 3rd, which
      // isn't counted; the fork, which isn't collected, has one of the user's too.
      Releases: (variables) => ({
        data: {
          nodes: (variables.ids as string[]).map((id) => ({
            id,
            releases: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: RELEASES[id] ?? [] },
          })),
        },
      }),
      Followers: () => ({ data: { user: { followers: { totalCount: owner === ME ? 3 : 8 } } } }),
      // GitHub attributes ATTRIBUTED_SHA to the user, in every repo; the git fixtures' commits match by address.
      Attributed: () => ({
        data: {
          node: {
            defaultBranchRef: {
              target: {
                history: {
                  pageInfo: { hasNextPage: false, endCursor: null },
                  nodes: [{ oid: ATTRIBUTED_SHA, author: { user: { id: user.id } } }],
                },
              },
            },
          },
        },
      }),
      // GitHub's count of private contributions: 5 a day for the user's own token, 3 for the org's, to tell which asked.
      Elsewhere: (variables) => elsewhereAnswer(variables, owner === ME ? 5 : 3),
      ReposById: (variables) => ({
        data: {
          nodes: (variables.ids as string[]).map((id) =>
            BY_ID.has(id) && !unseen.includes(id) ? { __typename: "Repository", ...BY_ID.get(id) } : null,
          ),
        },
        errors: (variables.ids as string[])
          .filter((id) => !BY_ID.has(id) || unseen.includes(id))
          .map(() => ({ type: "NOT_FOUND" })),
      }),
      RepoByName: (variables) => {
        const repo = Object.values(REPOS).find((r) => r.nameWithOwner === `${variables.owner}/${variables.name}`);
        return repo === undefined
          ? { data: { repository: null }, errors: [{ type: "NOT_FOUND" }] }
          : { data: { repository: repo } };
      },
      Search: (variables) => {
        const query = String(variables.query);
        const elsewhere = query.includes(" -user:");
        if (query.includes("reviewed-by")) return searchPage([]);
        if (query.startsWith("is:issue")) {
          return searchPage(
            elsewhere
              ? [{ id: "I_1", createdAt: "2026-03-04T09:00:00Z", closedAt: null, ...repoRef("R_thing", 78) }]
              : [],
          );
        }
        if (elsewhere) return searchPage([pr("PR_lib", "R_lib", 77)]);
        if (query.includes(`user:${ME.login}`)) return searchPage([pr("PR_tool", "R_tool", ME.databaseId)]);
        return searchPage([
          pr("PR_client", "R_client", ORG.databaseId, { state: "OPEN", mergedAt: null, closedAt: null }),
        ]);
      },
    },
  });
}

const commit = (sha: string, extra: Partial<LogCommit> = {}): LogCommit => ({
  sha: sha.padEnd(40, "0"),
  parents: ["b".repeat(40)],
  authorEmail: MY_EMAIL,
  authorName: "Octo",
  authorDate: "2026-03-02T09:00:00Z",
  subject: "feat: a change",
  coAuthors: [],
  files: [{ path: "src/a.ts", added: 10, removed: 2 }],
  ...extra,
});

function setup(
  overrides: Partial<CollectInput> = {},
  configExtra: Record<string, unknown> = {},
  orgRepos: object[] = [REPOS.client],
) {
  const s1 = github(ME, "User", [REPOS.tool, REPOS.plan, REPOS.fork, REPOS.empty], ME, ["R_hidden"]);
  const s2 = github(ORG, "Organization", orgRepos);
  const sources: SourceToken[] = [
    { label: "s1", token: "token-one" },
    { label: "s2", token: "token-two" },
  ];
  const clones: { name: string; token: string | undefined }[] = [];
  const history: Record<string, LogCommit[]> = {
    // a9 is from an address the run isn't given, but GitHub attributes it to the user.
    "octo-cat/tool": [
      commit("a1"),
      commit("a2", { authorEmail: "mona@example.com" }),
      commit("a9", { authorEmail: "octo-work@example.com", authorDate: "2026-03-04T09:00:00Z" }),
    ],
    // Its commit touches a test file too: its 4 test lines reach the day's row.
    "octo-cat/secret-plan": [
      commit("b1", {
        authorDate: "2026-03-05T09:00:00Z",
        files: [
          { path: "src/a.ts", added: 10, removed: 2 },
          { path: "tests/plan.test.ts", added: 3, removed: 1 },
        ],
      }),
    ],
    "acme-labs/client-app": [
      commit("c1"),
      commit("c2", {
        authorDate: "2026-03-09T09:00:00Z",
        files: [{ path: "src/imported/big.ts", added: 6000, removed: 2 }],
      }),
    ],
    "someone/lib": [commit("d1", { files: [{ path: "lib.py", added: 4, removed: 0 }] })],
    "third/party": [commit("e1")],
    "acme-labs/open-tool": [commit("f1")],
  };
  const config = resolveConfig({
    schemaVersion: SCHEMA_VERSION,
    sources: [
      { label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" },
      { label: "s2", kind: "github", secret: "TALLIED_SOURCE_2" },
    ],
    groups: [
      { label: "Personal", sources: ["s1"] },
      { label: "Work", sources: ["s2"], countReposYouDontOwn: false },
    ],
    ...configExtra,
  } as never);
  const input: CollectInput = {
    config,
    sources,
    emails: [MY_EMAIL, `${ME.databaseId}+${ME.login}@users.noreply.github.com`],
    talliedOwner: ME.login,
    now: NOW,
    clientFor: (token) => fakeClient(token === "token-one" ? s1 : s2),
    readHistory: async (read: ReadRepoInput) => {
      const name = /^https:\/\/github\.com\/(.+)\.git$/.exec(read.remote)?.[1] ?? "";
      clones.push({ name, token: read.token });
      return (history[name] ?? []).filter((c) => read.select?.(c) ?? true);
    },
    ...overrides,
  };
  return { input, clones, config };
}

describe("collect", () => {
  test("counts each source owner's repos in its groups, and others' repos where the user worked, forks left out", async () => {
    const { input } = setup();
    const result = await collect(input);
    expect(result.repos.map((repo) => [repo.name, repo.private, repo.groups])).toEqual([
      ["octo-cat/tool", false, ["Personal"]],
      ["octo-cat/secret-plan", true, ["Personal"]],
      ["octo-cat/nothing-yet", false, ["Personal"]],
      ["acme-labs/client-app", true, ["Work"]],
      ["someone/lib", false, ["Personal"]],
      ["other/thing", false, ["Personal"]],
    ]);
    expect(result.problems).toEqual([]);
  });

  test("clones what has history to count, each with its source's token: not an empty repo, nor one with no merged PR", async () => {
    const { input, clones } = setup();
    await collect(input);
    expect(clones).toEqual([
      { name: "octo-cat/tool", token: "token-one" },
      { name: "octo-cat/secret-plan", token: "token-one" },
      { name: "acme-labs/client-app", token: "token-two" },
      { name: "someone/lib", token: "token-one" },
    ]);
  });

  test("counts a commit GitHub attributes to the user, though no address matches, asking with the repo's and user's IDs", async () => {
    const { input } = setup();
    const { days } = await collect(input);
    expect(days.find((day) => day.repo === "R_tool" && day.date === "2026-03-04")).toMatchObject({
      commits: 1,
      linesAdded: 10,
    });
    const s1 = setup().input;
    const asked: Record<string, unknown>[] = [];
    await collect({
      ...s1,
      clientFor: (token) => {
        const client = (s1.clientFor as (token: string) => Client)(token);
        return {
          ...client,
          graphql: (q, variables) => {
            if (q.includes("query Attributed")) asked.push(variables);
            return client.graphql(q, variables);
          },
        };
      },
    });
    expect(asked.map((v) => [v.repo, v.user])).toContainEqual(["R_tool", ME.id]);
    // Without attribution, the same commit isn't the user's: only addresses would count.
    const { input: plain } = setup();
    const none = await collect({
      ...plain,
      clientFor: (token) => {
        const client = (plain.clientFor as (token: string) => Client)(token);
        return {
          ...client,
          graphql: (q, variables) =>
            q.includes("query Attributed")
              ? Promise.resolve({
                  data: {
                    node: {
                      defaultBranchRef: {
                        target: { history: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } },
                      },
                    },
                  } as never,
                  errors: [],
                })
              : client.graphql(q, variables),
        };
      },
    });
    expect(none.days.find((day) => day.repo === "R_tool" && day.date === "2026-03-04")).toBeUndefined();
  });

  test("puts git's commits and lines and the API's PRs, reviews and issues on one row per repo per day", async () => {
    const { input } = setup();
    const { days } = await collect(input);
    const row = (repo: string, date: string) => days.find((day) => day.repo === repo && day.date === date);
    expect(row("R_tool", "2026-03-02")).toEqual({
      date: "2026-03-02",
      repo: "R_tool",
      commits: 1,
      prsOpened: 1,
      prsMerged: 1,
      reviews: 0,
      issuesOpened: 0,
      linesAdded: 10,
      linesRemoved: 2,
      importedAdded: 0,
      importedRemoved: 0,
      languages: [{ name: "TypeScript", added: 10, removed: 2 }],
      commitHours: { "9": 1 },
      commitTypes: { feat: 1 },
      commitSizes: [0, 1, 0, 0, 0, 0],
      subjectLengths: [1, 0, 0, 0, 0],
      commitTimes: [Date.parse("2026-03-02T09:00:00Z")],
      // Its PR: 3 lines added and 1 removed, merged two hours after opening.
      prSizes: [1, 0, 0, 0, 0, 0],
      prMergeHours: { "1": 1 },
      releases: 1,
    });
    expect(row("R_client", "2026-03-02")).toMatchObject({ commits: 1, prsOpened: 1, prsMerged: 0 });
    // A commit over the import threshold counts as a commit, with its lines as imported lines in no language.
    expect(row("R_client", "2026-03-09")).toMatchObject({
      commits: 1,
      linesAdded: 0,
      linesRemoved: 0,
      importedAdded: 6000,
      importedRemoved: 2,
      languages: [],
      commitSizes: [0, 0, 0, 0, 0, 1],
    });
    expect(days.some((day) => day.repo === "R_tool" && day.date === "2026-03-03")).toBe(false);
    expect(row("R_tool", "2026-03-05")).toMatchObject({ releases: 1 });
    expect(row("R_plan", "2026-03-05")).toMatchObject({ commits: 1, linesAdded: 13, linesRemoved: 3, testLines: 4 });
    expect(days.some((day) => day.repo === "R_fork")).toBe(false);
    expect(row("R_lib", "2026-03-02")).toMatchObject({ commits: 1, prsOpened: 1, prsMerged: 1, linesAdded: 4 });
    expect(row("R_thing", "2026-03-04")).toMatchObject({
      commits: 0,
      issuesOpened: 1,
      commitHours: {},
      commitTypes: {},
      commitSizes: [0, 0, 0, 0, 0, 0],
      commitTimes: [],
    });
    expect(row("R_plan", "2026-03-05")).toMatchObject({ commits: 1 });
    expect(days.map((day) => `${day.date} ${day.repo}`)).toEqual(
      [...days.map((day) => `${day.date} ${day.repo}`)].sort(),
    );
  });

  test("leaves others' repos out of a group that doesn't count them, or that has no source", async () => {
    const off = setup({}, { countReposYouDontOwn: false });
    const offRepos = (await collect(off.input)).repos.map((repo) => repo.name);
    expect(offRepos).not.toContain("someone/lib");
    expect(offRepos).not.toContain("other/thing");
    expect(off.clones.map((clone) => clone.name)).not.toContain("someone/lib");
    const noSource = setup(
      {},
      {
        groups: [
          { label: "Personal", sources: ["s1"] },
          { label: "Loose", repos: ["R_tool"], countReposYouDontOwn: true },
        ],
      },
    );
    const { repos } = await collect(noSource.input);
    expect(repos.find((repo) => repo.name === "someone/lib")?.groups).toEqual(["Personal"]);
  });

  test("gives the leak test the unnamed source owners and the user's emails, trimmed, without their own noreply", async () => {
    const { input } = setup({
      emails: [
        ` ${MY_EMAIL} `,
        "",
        ` ${ME.databaseId}+${ME.login}@users.noreply.github.com `,
        "OCTO-CAT@users.noreply.github.com",
        "someone-else@users.noreply.github.com",
      ],
    });
    const { terms } = await collect(input);
    expect(terms).toEqual({
      unnamedOwners: [{ login: ORG.login, nodeId: ORG.id }],
      emails: [MY_EMAIL, "someone-else@users.noreply.github.com"],
    });
  });

  test("names no owner in named.owners, whatever its case, and shows its public repos", async () => {
    const { input } = setup({}, { named: { owners: ["ACME-Labs"] } }, [REPOS.client, REPOS.openTool]);
    const result = await collect(input);
    expect(result.terms.unnamedOwners).toEqual([]);
    expect(result.repos.find((repo) => repo.name === "acme-labs/open-tool")?.private).toBe(false);
  });

  test("collects an unnamed source owner's public repo as private, so its name isn't published", async () => {
    const { input } = setup({}, {}, [REPOS.client, REPOS.openTool]);
    const result = await collect(input);
    expect(result.repos.find((repo) => repo.name === "acme-labs/open-tool")?.private).toBe(true);
    expect(result.repos.find((repo) => repo.name === "octo-cat/tool")?.private).toBe(false);
    // What GitHub itself says stays apart, so a held-back public repo never counts as made private.
    expect(result.repos.find((repo) => repo.name === "acme-labs/open-tool")?.privateOnGitHub).toBe(false);
    expect(result.repos.find((repo) => repo.name === "octo-cat/tool")?.privateOnGitHub).toBe(false);
    expect(result.repos.find((repo) => repo.name === "acme-labs/client-app")?.privateOnGitHub).toBe(true);
    // Each repo carries its stars, forks and creation time, and the result the user's followers.
    expect(result.repos.find((repo) => repo.name === "octo-cat/tool")).toMatchObject({
      stars: 12,
      forks: 2,
      createdAt: "2024-01-01T00:00:00Z",
    });
    // The first source's count: s2's token reads 8, but every token acts for the same user.
    expect(result.followers).toBe(3);
  });

  test("refuses an unnamed source owner's public repo listed by node ID anywhere in the config", async () => {
    const { input } = setup(
      {},
      {
        groups: [
          { label: "Personal", sources: ["s1"], repos: ["R_open"] },
          { label: "Work", sources: ["s2"] },
        ],
        private: { anonymousRows: [{ id: "R_open", number: 1 }] },
        named: { repos: ["R_open", "R_client"] },
        cards: {
          scoped: [
            { card: "rhythm", group: "Work" },
            { card: "rhythm", repo: "R_open" },
          ],
        },
      },
      [REPOS.client, REPOS.openTool],
    );
    const { problems } = await collect(input);
    expect(problems).toEqual([
      "groups[0].repos[0]: a public repo of an owner not in named.owners; its node ID would show its name",
      "private.anonymousRows[0]: a public repo of an owner not in named.owners; its node ID would show its name",
      "named.repos[0]: a public repo of an owner not in named.owners; its node ID would show its name",
      "cards.scoped[1].repo: a public repo of an owner not in named.owners; its node ID would show its name",
    ]);
    const named = setup({}, { named: { owners: ["acme-labs"], repos: ["R_open"] } }, [REPOS.client, REPOS.openTool]);
    expect((await collect(named.input)).problems).toEqual([]);
    // The Tallied repo's owner is always named, so its own public repo may be listed by node ID.
    const own = setup({}, { named: { repos: ["R_tool"] } }, [REPOS.client, REPOS.openTool]);
    expect((await collect(own.input)).problems).toEqual([]);
  });

  test("stops on a token for no source, a source given twice, or a source with no token", async () => {
    const { input } = setup();
    const [s1, s2] = input.sources as SourceToken[];
    await expect(collect({ ...input, sources: [s1 as SourceToken] })).rejects.toThrow("source s2: no token given");
    await expect(collect({ ...input, sources: [s1 as SourceToken, s1 as SourceToken] })).rejects.toThrow(
      "source s1: given twice",
    );
    await expect(
      collect({ ...input, sources: [s1 as SourceToken, s2 as SourceToken, { label: "s9", token: "x" }] }),
    ).rejects.toThrow("source s9: not in the config");
  });

  test("reports a scoped card's private repo given by name, so it stays out of the config, and reads no history", async () => {
    const { input, clones } = setup({}, { cards: { scoped: [{ card: "rhythm", repo: "octo-cat/secret-plan" }] } });
    const result = await collect(input);
    expect(result.problems).toEqual([
      "cards.scoped[0].repo: that repo is private; give it by its node ID so its name stays out of the config",
    ]);
    expect(clones).toEqual([]);
    // A public repo given by name is fine, and adds no repo of its own.
    const open = setup({}, { cards: { scoped: [{ card: "rhythm", repo: "octo-cat/tool" }] } });
    expect((await collect(open.input)).problems).toEqual([]);
    // A source owner's public repo, collected as private while its owner isn't in named.owners, can't be named either.
    const scoped = { cards: { scoped: [{ card: "rhythm", repo: "acme-labs/open-tool" }] } };
    const hidden = setup({}, scoped, [REPOS.client, REPOS.openTool]);
    expect((await collect(hidden.input)).problems).toEqual([
      "cards.scoped[0].repo: its owner is a source owner that isn't in named.owners",
    ]);
    const shown = setup({}, { ...scoped, named: { owners: ["acme-labs"] } }, [REPOS.client, REPOS.openTool]);
    expect((await collect(shown.input)).problems).toEqual([]);
  });

  test("reports a group repo it can't use by its place in the config, and then reads no history", async () => {
    const { input, clones } = setup(
      {},
      {
        groups: [
          {
            label: "Personal",
            sources: ["s1"],
            repos: ["someone/lib", "octo-cat/secret-plan", "R_kgDOnothing", "R_fork"],
          },
        ],
        countReposYouDontOwn: false,
      },
    );
    const result = await collect(input);
    expect(result.problems).toEqual([
      "groups[0].repos[1]: that repo is private; give it by its node ID so its name stays out of the config",
      "groups[0].repos[2]: no source can see a repo with that ID",
      "groups[0].repos[3]: that repo is a fork",
    ]);
    expect(clones).toEqual([]);
    expect(result.repos).toEqual([]);
  });

  test("adds a group's own repos and clones them, with the token of a source that sees them", async () => {
    const { input, clones } = setup(
      {},
      {
        groups: [
          { label: "Personal", sources: ["s1"], repos: ["someone/lib", "R_thing"] },
          { label: "Picked", repos: ["R_client", "R_hidden"] },
        ],
        countReposYouDontOwn: false,
      },
    );
    const result = await collect(input);
    expect(result.problems).toEqual([]);
    const groupsOf = (name: string) => result.repos.find((repo) => repo.name === name)?.groups;
    expect(groupsOf("someone/lib")).toEqual(["Personal"]);
    expect(groupsOf("other/thing")).toEqual(["Personal"]);
    expect(groupsOf("acme-labs/client-app")).toEqual(["Picked"]);
    expect(groupsOf("third/party")).toEqual(["Picked"]);
    // other/thing was found through an issue, with no merged PR, yet it's cloned because a group lists it; one only s2
    // can see is read with s2's token.
    expect(clones).toContainEqual({ name: "other/thing", token: "token-one" });
    expect(clones).toContainEqual({ name: "someone/lib", token: "token-one" });
    expect(clones).toContainEqual({ name: "third/party", token: "token-two" });
    // A listed repo outside the source owners still gets the user's PRs there.
    expect(result.days.find((day) => day.repo === "R_lib")).toMatchObject({ prsOpened: 1, commits: 1 });
    // third/party is seen only by s2, and others' PRs are read with s1's token: commits, but no PRs or issues.
    expect(result.days.find((day) => day.repo === "R_hidden")).toMatchObject({
      commits: 1,
      prsOpened: 0,
      issuesOpened: 0,
    });
  });

  test("accepts the Tallied repo's owner in any letter case", async () => {
    const { input } = setup({ talliedOwner: ME.login.toUpperCase() });
    expect((await collect(input)).problems).toEqual([]);
  });

  test("reads an App source and an org's fine-grained token source side by side", async () => {
    const { input } = setup();
    // s2 is a fine-grained token for the org: refused the installation's repo list, it acts for the user and sees the
    // org's private repos.
    const asToken = (client: ReturnType<typeof fakeClient>): ReturnType<typeof fakeClient> => ({
      graphql: (query, variables) =>
        query.startsWith("query Viewer")
          ? Promise.resolve({ data: { viewer: ME } as never, errors: [] })
          : client.graphql(query, variables),
      rest: (path) => {
        if (path.startsWith("/installation/repositories")) return Promise.reject(new ClientError("refused", 403));
        if (path.startsWith("/user/repos?"))
          return Promise.resolve([{ private: true, owner: { id: ORG.databaseId } }] as never);
        return client.rest(path);
      },
    });
    const result = await collect({
      ...input,
      clientFor: (token) =>
        token === "token-one"
          ? fakeClient(github(ME, "User", [REPOS.tool, REPOS.plan]))
          : asToken(fakeClient(github(ORG, "Organization", [REPOS.client]))),
    });
    expect(result.problems).toEqual([]);
    // Both sources' own repos are collected (the rest are repos the user worked in elsewhere).
    expect(result.repos.map((repo) => repo.name)).toEqual(
      expect.arrayContaining(["acme-labs/client-app", "octo-cat/secret-plan", "octo-cat/tool"]),
    );
  });

  test("hands a fine-grained source's <secret>_OWNER to the read, for a token that sees no private repo", async () => {
    const { input } = setup();
    const asToken = (client: ReturnType<typeof fakeClient>): ReturnType<typeof fakeClient> => ({
      graphql: (query, variables) =>
        query.startsWith("query Viewer")
          ? Promise.resolve({ data: { viewer: ME } as never, errors: [] })
          : client.graphql(query, variables),
      rest: (path) => {
        if (path.startsWith("/installation/repositories")) return Promise.reject(new ClientError("refused", 403));
        if (path.startsWith("/user/repos?")) return Promise.resolve([] as never);
        return client.rest(path);
      },
    });
    const result = await collect({
      ...input,
      sources: [
        { label: "s1", token: "token-one" },
        { label: "s2", token: "token-two", ownerLogin: ORG.login },
      ],
      clientFor: (token) =>
        token === "token-one"
          ? fakeClient(github(ME, "User", [REPOS.tool, REPOS.plan]))
          : asToken(fakeClient(github(ORG, "Organization", [REPOS.client]))),
    });
    expect(result.problems).toEqual([]);
    expect(result.repos.map((repo) => repo.name)).toContain("acme-labs/client-app");
  });

  test("contributions elsewhere: GitHub's count every day, read once with the first source, when no source lists a private repo", async () => {
    const { input } = setup();
    const one = await collect({
      ...input,
      sources: [{ label: "s1", token: "token-one" }],
      config: resolveConfig({
        schemaVersion: SCHEMA_VERSION,
        sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
      }),
      clientFor: () => fakeClient(github(ME, "User", [REPOS.tool])),
    });
    expect(one.elsewhere).toHaveLength(365);
    expect(one.elsewhere?.every((day) => day.contributions === 5)).toBe(true);
    expect(one.elsewhereLeftOut).toBeUndefined();
    const mine = github(ME, "User", [REPOS.tool]);
    const org = github(ORG, "Organization", [REPOS.openTool]);
    const two = await collect({
      ...input,
      clientFor: (token) => fakeClient(token === "token-one" ? mine : org),
    });
    // GitHub's count is read once, with the first source's token, and isn't added up across sources.
    expect(two.elsewhere).toHaveLength(365);
    expect(two.elsewhere?.every((day) => day.contributions === 5)).toBe(true);
    expect(org.requests.some((r) => r.operation === "Elsewhere")).toBe(false);
  });

  test("contributions elsewhere leave out days GitHub counts none on, keeping the others' counts", async () => {
    const { input } = setup();
    const fake = github(ME, "User", [REPOS.tool]);
    const oneSource = {
      ...input,
      sources: [{ label: "s1", token: "token-one" }],
      config: resolveConfig({
        schemaVersion: SCHEMA_VERSION,
        sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
      }),
    };
    const none = await collect({
      ...oneSource,
      clientFor: () => answeringElsewhere(fakeClient(fake), (variables) => elsewhereAnswer(variables, 0)),
    });
    expect(none.elsewhere).toEqual([]);
    // Every other day asked for in a query has 2, the rest none: 16 days of each 31-day query, 12 of the last 24.
    const some = await collect({
      ...oneSource,
      clientFor: () =>
        answeringElsewhere(fakeClient(fake), (variables) => {
          const user: Record<string, { restrictedContributionsCount: number }> = {};
          for (const key of Object.keys(variables).filter((k) => k.startsWith("f"))) {
            user[`d${key.slice(1)}`] = { restrictedContributionsCount: Number(key.slice(1)) % 2 === 0 ? 2 : 0 };
          }
          return { data: { user } };
        }),
    });
    expect(some.elsewhere).toHaveLength(11 * 16 + 12);
    expect(some.elsewhere?.every((day) => day.contributions === 2)).toBe(true);
    expect(some.elsewhere?.[0]?.date).toBe(pastYearUtcDays(NOW)[0]);
  });

  test("contributions elsewhere are left out, unread, when any source lists a private repo, since GitHub's count may hold its work", async () => {
    const { input } = setup();
    for (const [mineRepos, orgRepos] of [
      [[REPOS.tool, REPOS.plan], [REPOS.openTool]],
      [[REPOS.tool], [REPOS.client]],
      // A private fork isn't collected, but its owner's source still reads a private repo.
      [[REPOS.tool, { ...REPOS.fork, isPrivate: true }], [REPOS.openTool]],
    ]) {
      const mine = github(ME, "User", mineRepos as object[]);
      const org = github(ORG, "Organization", orgRepos as object[]);
      const result = await collect({
        ...input,
        clientFor: (token) => fakeClient(token === "token-one" ? mine : org),
      });
      expect(result.elsewhere).toBeUndefined();
      expect(result.elsewhereLeftOut).toBe(true);
      expect([...mine.requests, ...org.requests].some((r) => r.operation === "Elsewhere")).toBe(false);
    }
  });

  test("contributions elsewhere are left out, unread, when a group's own repos add a private repo no source owns", async () => {
    const { input } = setup(
      {},
      {
        groups: [
          { label: "All", sources: ["s1", "s2"] },
          { label: "Picked", repos: ["R_client"] },
        ],
        countReposYouDontOwn: false,
      },
    );
    const mine = github(ME, "User", [REPOS.tool]);
    const org = github(ORG, "Organization", [REPOS.openTool]);
    const result = await collect({ ...input, clientFor: (token) => fakeClient(token === "token-one" ? mine : org) });
    expect(result.problems).toEqual([]);
    expect(result.repos.find((repo) => repo.name === "acme-labs/client-app")?.groups).toEqual(["Picked"]);
    expect(result.elsewhere).toBeUndefined();
    expect(result.elsewhereLeftOut).toBe(true);
    expect([...mine.requests, ...org.requests].some((r) => r.operation === "Elsewhere")).toBe(false);
  });

  test("contributions elsewhere aren't read, or noted as left out, once narrowed off", async () => {
    const { input } = setup();
    const off = await collect({ ...input, config: { ...input.config, contributionsElsewhere: false } });
    expect(off.elsewhere).toBeUndefined();
    expect(off.elsewhereLeftOut).toBeUndefined();
  });

  test("contributions elsewhere stop the read, naming the first source, when its read fails", async () => {
    const { input } = setup();
    const fake = github(ME, "User", [REPOS.tool]);
    await expect(
      collect({
        ...input,
        sources: [{ label: "s1", token: "token-one" }],
        config: resolveConfig({
          schemaVersion: SCHEMA_VERSION,
          sources: [{ label: "s1", kind: "github", secret: "TALLIED_SOURCE_1" }],
        }),
        clientFor: () => answeringElsewhere(fakeClient(fake), () => ({ data: null, errors: [{ type: "FORBIDDEN" }] })),
      }),
    ).rejects.toThrow(/^source s1: a GraphQL query failed/);
  });

  test("reads the user as the Tallied repo's owner, by login, with every source's token", async () => {
    const asked: unknown[] = [];
    const { input } = setup();
    await collect({
      ...input,
      talliedOwner: "Octo-Cat",
      clientFor: (token) => {
        const fake =
          token === "token-one"
            ? github(ME, "User", [REPOS.tool, REPOS.plan])
            : github(ORG, "Organization", [REPOS.client]);
        const client = fakeClient(fake);
        return {
          graphql: (query, variables) => {
            if (query.includes("user(login: $login) { login id")) asked.push(variables.login);
            return client.graphql(query, variables);
          },
          rest: client.rest,
        };
      },
    });
    expect(asked).toEqual(["Octo-Cat", "Octo-Cat"]);
  });

  test("stops when two sources read the same owner", async () => {
    const { input } = setup();
    await expect(
      collect({ ...input, clientFor: () => fakeClient(github(ME, "User", [REPOS.tool, REPOS.plan])) }),
    ).rejects.toThrow("sources s1 and s2 read the same owner");
  });

  test("passes on any other failure as it is", async () => {
    const { input } = setup({
      readHistory: async () => {
        throw new TypeError("something else");
      },
    });
    await expect(collect(input)).rejects.toThrow(TypeError);
  });

  test("stops before cloning when GitHub won't say which of a repo's commits are the user's, naming only the source", async () => {
    const { input, clones } = setup();
    await expect(
      collect({
        ...input,
        clientFor: (token) => {
          const client = (input.clientFor as (token: string) => Client)(token);
          return {
            ...client,
            graphql: (q, variables) =>
              q.includes("query Attributed")
                ? Promise.resolve({ data: { node: null } as never, errors: [] })
                : client.graphql(q, variables),
          };
        },
      }),
    ).rejects.toThrow("source s1: GitHub didn't return a repo for its commits");
    expect(clones).toEqual([]);
  });

  test("stops on a repo whose history can't be read, naming only the source", async () => {
    const { ReadRepoError } = await import("./git/read-repo.ts");
    const { input } = setup({
      readHistory: async () => {
        throw new ReadRepoError("couldn't read a repo's history (clone: git exited 128)");
      },
    });
    await expect(collect(input)).rejects.toThrow("source s1: couldn't read a repo's history (clone: git exited 128)");
  });
});

describe("what core publishes from it", () => {
  test("passes the leak test, and never shows a private repo's name, an unnamed owner or an email", async () => {
    const { input, config } = setup({}, {}, [REPOS.client, REPOS.openTool]);
    const result = await collect(input);
    const collected: Collected = {
      generatedAt: "2026-12-03T12:00:00Z",
      timezone: "UTC",
      repos: result.repos,
      days: result.days,
    };
    const dataFile = publish(collected, config);
    const text = `${JSON.stringify(dataFile)}\n`;
    const violations = leakTest({
      collected,
      config,
      dataFile,
      files: [{ path: "tallied.json", text }],
      terms: result.terms,
      talliedOwner: input.talliedOwner,
    });
    expect(violations).toEqual([]);
    for (const hidden of [
      "secret-plan",
      "acme-labs",
      "client-app",
      "R_plan",
      "R_client",
      "700002",
      "700005",
      "open-tool",
      "R_open",
      "700008",
      MY_EMAIL,
    ]) {
      expect(text).not.toContain(hidden);
    }
    expect(text).toContain("octo-cat/tool");
    expect(text).toContain("someone/lib");
  });

  test("its terms alone catch an unnamed source owner and an email, if they were published", async () => {
    // s2's repos are in no group, so nothing collected shows its owner: only collect's terms know it.
    const { input, config } = setup({}, { groups: [{ label: "Personal", sources: ["s1"] }] });
    const result = await collect(input);
    expect(result.repos.some((repo) => repo.name.startsWith(`${ORG.login}/`))).toBe(false);
    const collected: Collected = {
      generatedAt: "2026-12-03T12:00:00Z",
      timezone: "UTC",
      repos: result.repos,
      days: result.days,
    };
    const dataFile = publish(collected, config);
    const leak = (terms: typeof result.terms) =>
      leakTest({
        collected,
        config,
        dataFile,
        files: [{ path: "tallied.json", text: `${JSON.stringify(dataFile)}\n${ORG.login} ${ORG.id} ${MY_EMAIL}\n` }],
        terms,
        talliedOwner: input.talliedOwner,
      })
        .map((violation) => violation.rule)
        .sort();
    expect(leak(result.terms)).toEqual(["email", "unnamed-owner", "unnamed-owner"]);
    expect(leak({ unnamedOwners: [], emails: [] })).toEqual([]);
  });
});

describe("collect's releases in another time zone", () => {
  test("puts a release on its day in the configured zone", async () => {
    // 15:00 UTC on 2 March is midnight on the 3rd in Tokyo.
    const { input } = setup({}, { timezone: "Asia/Tokyo" });
    const { days } = await collect(input);
    const releases = days.filter((day) => day.repo === "R_tool" && day.releases !== undefined);
    expect(releases.map((day) => [day.date, day.releases])).toEqual([
      ["2026-03-03", 1],
      ["2026-03-05", 1],
    ]);
  });
});
