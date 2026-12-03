import { describe, expect, test } from "bun:test";
import { checkNamedRepos } from "./config-repos.ts";
import { fakeClient, fakeGithub, ME, ORG, repoNode } from "./fake-github.ts";

const REPOS: Record<string, unknown> = {
  "octo-cat/open": repoNode("R_1", "octo-cat/open"),
  "octo-cat/closed": repoNode("R_2", "octo-cat/closed", { isPrivate: true }),
  "acme-labs/tool": repoNode("R_3", "acme-labs/tool"),
  "someone/lib": { ...repoNode("R_4", "someone/lib"), owner: { id: "U_x", databaseId: 77 } },
};

const github = () =>
  fakeGithub({
    graphql: {
      RepoByName: (variables) => {
        const repository = REPOS[`${variables.owner}/${variables.name}`];
        return repository === undefined
          ? { data: { repository: null }, errors: [{ type: "NOT_FOUND", path: ["repository"] }] }
          : { data: { repository } };
      },
    },
  });

const rules = { sourceOwners: [ME.databaseId, ORG.databaseId], namedOwners: [], talliedOwner: "Octo-Cat" };

describe("checkNamedRepos", () => {
  test("passes a public repo of the Tallied repo's owner, or of an owner that isn't a source", async () => {
    const refs = [
      { place: "groups[0].repos[0]", name: "octo-cat/open" },
      { place: "groups[0].repos[1]", name: "someone/lib" },
    ];
    expect(await checkNamedRepos(fakeClient(github()), "s1", refs, rules)).toEqual({
      repos: [
        { place: "groups[0].repos[0]", id: "R_1" },
        { place: "groups[0].repos[1]", id: "R_4" },
      ],
      problems: [],
    });
  });

  test("refuses a private repo, one it can't see, and one whose source owner isn't named, by place only", async () => {
    const refs = [
      { place: "groups[1].repos[0]", name: "octo-cat/closed" },
      { place: "groups[1].repos[1]", name: "octo-cat/gone" },
      { place: "groups[1].repos[2]", name: "acme-labs/tool" },
    ];
    const result = await checkNamedRepos(fakeClient(github()), "s1", refs, rules);
    expect(result.repos).toEqual([]);
    expect(result.problems).toEqual([
      "groups[1].repos[0]: that repo is private; give it by its node ID so its name stays out of the config",
      "groups[1].repos[1]: no public repo by that name; give a private repo by its node ID",
      "groups[1].repos[2]: its owner is a source owner that isn't in named.owners",
    ]);
    expect(result.problems.join(" ")).not.toMatch(/closed|gone|acme/);
  });

  test("passes a source owner's public repo once that owner is in named.owners", async () => {
    const refs = [{ place: "groups[0].repos[0]", name: "acme-labs/tool" }];
    const result = await checkNamedRepos(fakeClient(github()), "s1", refs, { ...rules, namedOwners: ["ACME-labs"] });
    expect(result.problems).toEqual([]);
  });
});
