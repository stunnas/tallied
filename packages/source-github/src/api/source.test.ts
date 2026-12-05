import { describe, expect, test } from "bun:test";
import { SourceError } from "./errors.ts";
import { fakeClient, fakeGithub, ME, ORG } from "./fake-github.ts";
import { identifySource } from "./source.ts";

const user = () => ({ data: { user: ME } });
const owner = (account: typeof ME | typeof ORG, kind: "User" | "Organization") => () => ({
  data: { repositoryOwner: { __typename: kind, login: account.login, id: account.id, databaseId: account.databaseId } },
});
const repo = (ownerId: number) => ({ owner: { id: ownerId } });
const PAGE_1 = "/installation/repositories?per_page=100&page=1";

describe("identifySource", () => {
  test("the user is the Tallied repo's owner by login, and the owner is the account the installation belongs to", async () => {
    const answered = fakeGithub({
      graphql: { User: user, Owner: owner(ORG, "Organization") },
      rest: {
        [PAGE_1]: { total_count: 2, repositories: [repo(ORG.databaseId), repo(ORG.databaseId)] },
        [`/user/${ORG.databaseId}`]: { login: ORG.login },
      },
    });
    expect(await identifySource(fakeClient(answered), "s1", ME.login)).toEqual({
      user: ME,
      owner: { login: ORG.login, id: ORG.id, databaseId: ORG.databaseId, kind: "Organization" },
    });
    expect(answered.requests.find((r) => r.operation === "User")?.variables).toEqual({ login: ME.login });
  });

  test("reads every page of the installation's repos", async () => {
    const full = Array.from({ length: 100 }, () => repo(ME.databaseId));
    const github = fakeGithub({
      graphql: { User: user, Owner: owner(ME, "User") },
      rest: {
        [PAGE_1]: { repositories: full },
        "/installation/repositories?per_page=100&page=2": { repositories: [repo(ME.databaseId)] },
        [`/user/${ME.databaseId}`]: { login: ME.login },
      },
    });
    expect((await identifySource(fakeClient(github), "s1", ME.login)).owner.login).toBe(ME.login);
    expect(github.requests.filter((r) => r.url.includes("/installation/repositories"))).toHaveLength(2);
  });

  test.each([401, 403])(
    "stops on a token that isn't an App installation token (GitHub answers %i), naming only the source",
    async (status) => {
      const github = fakeGithub({
        graphql: { User: user },
        rest: {},
        queue: [{ body: { data: { user: ME } } }, { status, body: {} }],
      });
      const error = await identifySource(fakeClient(github), "s3", ME.login).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(SourceError);
      expect(String(error)).toBe(
        `SourceError: source s3: its token isn't an App installation token (GitHub answered ${status})`,
      );
    },
  );

  const cases: [string, unknown, RegExp][] = [
    ["an installation with no repos", { repositories: [] }, /installed here with no repos/],
    ["repos of two owners", { repositories: [repo(ME.databaseId), repo(ORG.databaseId)] }, /more than one owner/],
    ["a repo list that isn't a list", { message: "x" }, /wasn't a list/],
    ["a repo with no owner number", { repositories: [{ owner: {} }] }, /was malformed/],
  ];
  test.each(cases)("stops on %s, naming only the source", async (_, answer, message) => {
    const github = fakeGithub({
      graphql: { User: user, Owner: owner(ORG, "Organization") },
      rest: { [PAGE_1]: answer },
    });
    const error = await identifySource(fakeClient(github), "s3", ME.login).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SourceError);
    expect(String(error)).toMatch(message);
    expect(String(error)).toMatch(/^SourceError: source s3: /);
    expect(String(error)).not.toContain(ORG.login);
    expect(String(error)).not.toContain(ME.login);
  });

  const broken: [string, Record<string, unknown>, Record<string, () => unknown>, string, RegExp][] = [
    ["a Tallied owner that isn't a login", {}, {}, "not a login!", /the Tallied repo's owner isn't a GitHub login/],
    [
      "a Tallied owner with no user account",
      {},
      { User: () => ({ data: { user: null }, errors: [{ type: "NOT_FOUND" }] }) },
      "acme-labs",
      /the Tallied repo's owner isn't a GitHub user/,
    ],
    [
      "an error GitHub sends with the user",
      {},
      { User: () => ({ data: { user: ME }, errors: [{ type: "FORBIDDEN" }] }) },
      ME.login,
      /GitHub returned FORBIDDEN/,
    ],
    [
      "an account lookup with no login",
      { [PAGE_1]: { repositories: [repo(ORG.databaseId)] }, [`/user/${ORG.databaseId}`]: {} },
      {},
      ME.login,
      /didn't name the token's owner/,
    ],
    [
      "an owner lookup that gives no GitHub login",
      { [PAGE_1]: { repositories: [repo(ORG.databaseId)] }, [`/user/${ORG.databaseId}`]: { login: "not a login!" } },
      {},
      ME.login,
      /named an owner that isn't a GitHub login/,
    ],
    [
      "an owner lookup that names another account",
      { [PAGE_1]: { repositories: [repo(ORG.databaseId)] }, [`/user/${ORG.databaseId}`]: { login: ORG.login } },
      { Owner: owner(ME, "User") },
      ME.login,
      /named a different owner/,
    ],
  ];
  test.each(broken)("stops on %s", async (_, rest, graphql, login, message) => {
    const github = fakeGithub({ graphql: { User: user, Owner: owner(ORG, "Organization"), ...graphql }, rest });
    await expect(identifySource(fakeClient(github), "s4", login)).rejects.toThrow(message);
  });

  test("stops when the installation lists more repos than a read lists", async () => {
    const page = { repositories: Array.from({ length: 100 }, () => repo(ME.databaseId)) };
    const rest = Object.fromEntries(
      Array.from({ length: 100 }, (_, i) => [`/installation/repositories?per_page=100&page=${i + 1}`, page]),
    );
    const github = fakeGithub({ graphql: { User: user }, rest });
    await expect(identifySource(fakeClient(github), "s1", ME.login)).rejects.toThrow(
      "sees more repos than a read lists",
    );
  });

  test("names the source when the repo list fails for another reason", async () => {
    const github = fakeGithub({
      graphql: { User: user },
      queue: [
        { body: { data: { user: ME } } },
        { status: 500, body: {} },
        { status: 500, body: {} },
        { status: 500, body: {} },
        { status: 500, body: {} },
      ],
    });
    await expect(identifySource(fakeClient(github), "s5", ME.login)).rejects.toThrow(
      /^source s5: a REST read failed: GitHub answered 500/,
    );
  });
});
