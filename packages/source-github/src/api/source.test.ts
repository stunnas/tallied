import { describe, expect, test } from "bun:test";
import { ClientError } from "./client.ts";
import { SourceError } from "./errors.ts";
import { fakeClient, fakeGithub, ME, ORG } from "./fake-github.ts";
import { identifySource } from "./source.ts";

const user = () => ({ data: { user: ME } });
const owner = (account: typeof ME | typeof ORG, kind: "User" | "Organization") => () => ({
  data: { repositoryOwner: { __typename: kind, login: account.login, id: account.id, databaseId: account.databaseId } },
});
const repo = (ownerId: number) => ({ owner: { id: ownerId } });
const viewer = () => ({ data: { viewer: ME } });
const restRepo = (ownerId: number, isPrivate: boolean) => ({ private: isPrivate, owner: { id: ownerId } });
/** GitHub's answer to a fine-grained token asking for an installation's repos. */
const REFUSED = { status: 403, body: {} };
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
    [
      "a Tallied owner that isn't a login",
      { [PAGE_1]: { repositories: [repo(ORG.databaseId)] } },
      {},
      "not a login!",
      /the Tallied repo's owner isn't a GitHub login/,
    ],
    [
      "a Tallied owner with no user account",
      { [PAGE_1]: { repositories: [repo(ORG.databaseId)] } },
      { User: () => ({ data: { user: null }, errors: [{ type: "NOT_FOUND" }] }) },
      "acme-labs",
      /the Tallied repo's owner isn't a GitHub user/,
    ],
    [
      "an error GitHub sends with the user",
      { [PAGE_1]: { repositories: [repo(ORG.databaseId)] } },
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

  test("stops when GitHub refuses a later page of the installation's repos", async () => {
    const full = { repositories: Array.from({ length: 100 }, () => repo(ME.databaseId)) };
    const github = fakeGithub({ graphql: { User: user }, rest: { [PAGE_1]: full }, queue: [] });
    const client = fakeClient(github);
    const refusing = {
      graphql: client.graphql,
      rest: <T>(path: string) =>
        path.includes("page=2") ? Promise.reject(new ClientError("refused", 403)) : client.rest<T>(path),
    };
    await expect(identifySource(refusing, "s1", ME.login)).rejects.toThrow(
      "source s1: GitHub refused a later page of the repo list",
    );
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

describe("identifySource, with a fine-grained token (refused the installation's repo list)", () => {
  test("takes a 401 on the installation read, as well as a 403, as a fine-grained token", async () => {
    const github = fakeGithub({
      queue: [{ status: 401, body: {} }],
      graphql: { Viewer: viewer, Owner: owner(ME, "User") },
      rest: {
        "/user/repos?per_page=100&page=1": [restRepo(ME.databaseId, true)],
        [`/user/${ME.databaseId}`]: { login: ME.login },
      },
    });
    expect((await identifySource(fakeClient(github), "s1", ME.login)).owner.login).toBe(ME.login);
    expect(github.requests.some((r) => r.operation === "Viewer")).toBe(true);
  });

  test("stops, naming no account, when an App's refused token acts for its bot", async () => {
    const bot = { ...ME, login: "tallied-run[bot]" };
    const github = fakeGithub({ queue: [REFUSED], graphql: { Viewer: () => ({ data: { viewer: bot } }) } });
    await expect(identifySource(fakeClient(github), "s7", ME.login)).rejects.toThrow(
      "source s7: GitHub refused the App's token the installation read; try the run again",
    );
  });

  test("stops when the token acts for another account than the Tallied repo's owner", async () => {
    const github = fakeGithub({ queue: [REFUSED], graphql: { Viewer: viewer } });
    await expect(identifySource(fakeClient(github), "s6", "someone-else")).rejects.toThrow(
      "source s6: its token acts for another account than the Tallied repo's owner",
    );
  });

  test("compares the account it acts for with the Tallied repo's owner without case", async () => {
    const github = fakeGithub({
      queue: [REFUSED],
      graphql: { Viewer: viewer, Owner: owner(ME, "User") },
      rest: {
        "/user/repos?per_page=100&page=1": [restRepo(ME.databaseId, true)],
        [`/user/${ME.databaseId}`]: { login: ME.login },
      },
    });
    expect((await identifySource(fakeClient(github), "s1", ME.login.toUpperCase())).user).toEqual(ME);
  });

  test("takes the owner of the private repos the token sees, looked up by account ID", async () => {
    const github = fakeGithub({
      queue: [REFUSED],
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") },
      rest: {
        "/user/repos?per_page=100&page=1": [restRepo(ME.databaseId, false), restRepo(ORG.databaseId, true)],
        [`/user/${ORG.databaseId}`]: { login: ORG.login },
      },
    });
    expect(await identifySource(fakeClient(github), "s1", ME.login, undefined)).toEqual({
      user: ME,
      owner: { login: ORG.login, id: ORG.id, databaseId: ORG.databaseId, kind: "Organization" },
    });
  });

  test("reads every page of the repo list", async () => {
    const full = Array.from({ length: 100 }, () => restRepo(ME.databaseId, false));
    const github = fakeGithub({
      queue: [REFUSED],
      graphql: { Viewer: viewer, Owner: owner(ME, "User") },
      rest: {
        "/user/repos?per_page=100&page=1": full,
        "/user/repos?per_page=100&page=2": [restRepo(ME.databaseId, true)],
        [`/user/${ME.databaseId}`]: { login: ME.login },
      },
    });
    expect((await identifySource(fakeClient(github), "s1", ME.login, undefined)).owner.login).toBe(ME.login);
  });

  test("takes the owner from _OWNER when the token sees no private repo", async () => {
    const github = fakeGithub({
      queue: [REFUSED],
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") },
      rest: { "/user/repos?per_page=100&page=1": [restRepo(ME.databaseId, false)] },
    });
    expect((await identifySource(fakeClient(github), "s1", ME.login, "Acme-Labs")).owner.databaseId).toBe(
      ORG.databaseId,
    );
  });

  test("accepts _OWNER when it names the detected owner", async () => {
    const github = fakeGithub({
      queue: [REFUSED],
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") },
      rest: { "/user/repos?per_page=100&page=1": [restRepo(ORG.databaseId, true)] },
    });
    expect((await identifySource(fakeClient(github), "s1", ME.login, ORG.login)).owner.login).toBe(ORG.login);
  });

  const cases: [string, Record<string, unknown>, string | undefined, RegExp][] = [
    [
      "private repos of two owners",
      { "/user/repos?per_page=100&page=1": [restRepo(ME.databaseId, true), restRepo(ORG.databaseId, true)] },
      undefined,
      /more than one owner/,
    ],
    ["no private repo and no _OWNER", { "/user/repos?per_page=100&page=1": [] }, undefined, /must be given in _OWNER/],
    [
      "an _OWNER that isn't the detected owner",
      { "/user/repos?per_page=100&page=1": [restRepo(ME.databaseId, true)] },
      ORG.login,
      /isn't the owner the token reads/,
    ],
    ["an _OWNER that isn't a login", { "/user/repos?per_page=100&page=1": [] }, "not a login!", /isn't a GitHub login/],
  ];
  test.each(cases)("stops on %s, naming only the source", async (_, rest, given, message) => {
    const github = fakeGithub({
      queue: [REFUSED],
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") },
      rest,
    });
    const error = await identifySource(fakeClient(github), "s3", ME.login, given).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SourceError);
    expect(String(error)).toMatch(message);
    expect(String(error)).toMatch(/^SourceError: source s3: /);
    expect(String(error)).not.toContain(ORG.login);
    expect(String(error)).not.toContain(ME.login);
  });

  test("names the source when GitHub fails", async () => {
    const github = fakeGithub({ queue: [REFUSED, { status: 401, body: {} }] });
    await expect(identifySource(fakeClient(github), "s2", ME.login, undefined)).rejects.toThrow(
      "source s2: a GraphQL query failed: GitHub answered 401",
    );
  });

  test("counts a repo GitHub doesn't plainly mark public as private", async () => {
    const github = fakeGithub({
      queue: [REFUSED],
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") },
      rest: {
        "/user/repos?per_page=100&page=1": [{ owner: { id: ORG.databaseId } }],
        [`/user/${ORG.databaseId}`]: { login: ORG.login },
      },
    });
    expect((await identifySource(fakeClient(github), "s1", ME.login, undefined)).owner.login).toBe(ORG.login);
  });

  const broken: [string, Record<string, unknown>, Record<string, () => unknown>, string | undefined, RegExp][] = [
    [
      "a repo list that isn't a list",
      { "/user/repos?per_page=100&page=1": { message: "x" } },
      {},
      undefined,
      /wasn't a list/,
    ],
    [
      "a private repo with no owner number",
      { "/user/repos?per_page=100&page=1": [{ private: true, owner: {} }] },
      {},
      undefined,
      /was malformed/,
    ],
    [
      "an account lookup with no login",
      { "/user/repos?per_page=100&page=1": [restRepo(ORG.databaseId, true)], [`/user/${ORG.databaseId}`]: {} },
      {},
      undefined,
      /didn't name the token's owner/,
    ],
    [
      "an owner lookup that names another account",
      {
        "/user/repos?per_page=100&page=1": [restRepo(ORG.databaseId, true)],
        [`/user/${ORG.databaseId}`]: { login: ORG.login },
      },
      { Owner: owner(ME, "User") },
      undefined,
      /named a different owner/,
    ],
    [
      "an owner that isn't found",
      { "/user/repos?per_page=100&page=1": [] },
      { Owner: () => ({ data: { repositoryOwner: null }, errors: [{ type: "NOT_FOUND" }] }) },
      "nobody-here",
      /the owner wasn't found/,
    ],
    [
      "an error GitHub sends with the viewer",
      { "/user/repos?per_page=100&page=1": [] },
      { Viewer: () => ({ data: { viewer: ME }, errors: [{ type: "FORBIDDEN" }] }) },
      undefined,
      /GitHub returned FORBIDDEN/,
    ],
  ];
  test.each(broken)("stops on %s", async (_, rest, graphql, given, message) => {
    const github = fakeGithub({
      queue: [REFUSED],
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization"), ...graphql },
      rest,
    });
    await expect(identifySource(fakeClient(github), "s4", ME.login, given)).rejects.toThrow(message);
  });

  test("stops when the token sees more repos than a read lists", async () => {
    const page = Array.from({ length: 100 }, () => restRepo(ME.databaseId, false));
    const rest = Object.fromEntries(
      Array.from({ length: 100 }, (_, i) => [`/user/repos?per_page=100&page=${i + 1}`, page]),
    );
    const github = fakeGithub({ queue: [REFUSED], graphql: { Viewer: viewer }, rest });
    await expect(identifySource(fakeClient(github), "s1", ME.login, undefined)).rejects.toThrow(
      "sees more repos than a read lists",
    );
  });

  test("names the source when the repo list fails", async () => {
    const github = fakeGithub({
      graphql: { Viewer: viewer },
      queue: [REFUSED, { body: { data: { viewer: ME } } }, { status: 401, body: {} }],
    });
    await expect(identifySource(fakeClient(github), "s5", ME.login, undefined)).rejects.toThrow(
      "source s5: a REST read failed: GitHub answered 401",
    );
  });
});
