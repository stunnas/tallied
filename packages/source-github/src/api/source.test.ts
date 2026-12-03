import { describe, expect, test } from "bun:test";
import { SourceError } from "./errors.ts";
import { fakeClient, fakeGithub, ME, ORG } from "./fake-github.ts";
import { identifySource } from "./source.ts";

const viewer = () => ({ data: { viewer: ME } });
const owner = (account: typeof ME | typeof ORG, kind: "User" | "Organization") => () => ({
  data: { repositoryOwner: { __typename: kind, login: account.login, id: account.id, databaseId: account.databaseId } },
});
const restRepo = (ownerId: number, isPrivate: boolean) => ({ private: isPrivate, owner: { id: ownerId } });

describe("identifySource", () => {
  test("takes the owner of the private repos the token sees, looked up by account ID", async () => {
    const github = fakeGithub({
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") },
      rest: {
        "/user/repos?per_page=100&page=1": [restRepo(ME.databaseId, false), restRepo(ORG.databaseId, true)],
        [`/user/${ORG.databaseId}`]: { login: ORG.login },
      },
    });
    expect(await identifySource(fakeClient(github), "s1", undefined)).toEqual({
      viewer: ME,
      owner: { login: ORG.login, id: ORG.id, databaseId: ORG.databaseId, kind: "Organization" },
    });
  });

  test("reads every page of the repo list", async () => {
    const full = Array.from({ length: 100 }, () => restRepo(ME.databaseId, false));
    const github = fakeGithub({
      graphql: { Viewer: viewer, Owner: owner(ME, "User") },
      rest: {
        "/user/repos?per_page=100&page=1": full,
        "/user/repos?per_page=100&page=2": [restRepo(ME.databaseId, true)],
        [`/user/${ME.databaseId}`]: { login: ME.login },
      },
    });
    expect((await identifySource(fakeClient(github), "s1", undefined)).owner.login).toBe(ME.login);
  });

  test("takes the owner from _OWNER when the token sees no private repo", async () => {
    const github = fakeGithub({
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") },
      rest: { "/user/repos?per_page=100&page=1": [restRepo(ME.databaseId, false)] },
    });
    expect((await identifySource(fakeClient(github), "s1", "Acme-Labs")).owner.databaseId).toBe(ORG.databaseId);
  });

  test("accepts _OWNER when it names the detected owner", async () => {
    const github = fakeGithub({
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") },
      rest: { "/user/repos?per_page=100&page=1": [restRepo(ORG.databaseId, true)] },
    });
    expect((await identifySource(fakeClient(github), "s1", ORG.login)).owner.login).toBe(ORG.login);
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
    const github = fakeGithub({ graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") }, rest });
    const error = await identifySource(fakeClient(github), "s3", given).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SourceError);
    expect(String(error)).toMatch(message);
    expect(String(error)).toMatch(/^SourceError: source s3: /);
    expect(String(error)).not.toContain(ORG.login);
    expect(String(error)).not.toContain(ME.login);
  });

  test("names the source when GitHub fails", async () => {
    const github = fakeGithub({ queue: [{ status: 401, body: {} }] });
    await expect(identifySource(fakeClient(github), "s2", undefined)).rejects.toThrow(
      "source s2: a GraphQL query failed: GitHub answered 401",
    );
  });

  test("counts a repo GitHub doesn't plainly mark public as private", async () => {
    const github = fakeGithub({
      graphql: { Viewer: viewer, Owner: owner(ORG, "Organization") },
      rest: {
        "/user/repos?per_page=100&page=1": [{ owner: { id: ORG.databaseId } }],
        [`/user/${ORG.databaseId}`]: { login: ORG.login },
      },
    });
    expect((await identifySource(fakeClient(github), "s1", undefined)).owner.login).toBe(ORG.login);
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
    const github = fakeGithub({ graphql: { Viewer: viewer, Owner: owner(ORG, "Organization"), ...graphql }, rest });
    await expect(identifySource(fakeClient(github), "s4", given)).rejects.toThrow(message);
  });

  test("stops when the token sees more repos than a read lists", async () => {
    const page = Array.from({ length: 100 }, () => restRepo(ME.databaseId, false));
    const rest = Object.fromEntries(
      Array.from({ length: 100 }, (_, i) => [`/user/repos?per_page=100&page=${i + 1}`, page]),
    );
    const github = fakeGithub({ graphql: { Viewer: viewer }, rest });
    await expect(identifySource(fakeClient(github), "s1", undefined)).rejects.toThrow(
      "sees more repos than a read lists",
    );
  });

  test("names the source when the repo list fails", async () => {
    const github = fakeGithub({
      graphql: { Viewer: viewer },
      queue: [{ body: { data: { viewer: ME } } }, { status: 401, body: {} }],
    });
    await expect(identifySource(fakeClient(github), "s5", undefined)).rejects.toThrow(
      "source s5: a REST read failed: GitHub answered 401",
    );
  });
});
