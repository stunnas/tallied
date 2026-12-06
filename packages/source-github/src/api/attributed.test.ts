import { describe, expect, test } from "bun:test";
import { attributedCommits } from "./attributed.ts";
import { fakeClient, fakeGithub, ME } from "./fake-github.ts";

const sha = (c: string) => c.repeat(40);
const MALFORMED = "GitHub's answer for a repo's commits was malformed";
const history = (nodes: unknown[], pageInfo: { hasNextPage: boolean; endCursor: string | null }) => ({
  data: { node: { defaultBranchRef: { target: { history: { pageInfo, nodes } } } } },
});
const page = (oids: string[], endCursor: string | null) =>
  history(
    oids.map((oid) => ({ oid, author: { user: { id: ME.id } } })),
    { hasNextPage: endCursor !== null, endCursor },
  );

describe("attributedCommits", () => {
  test("pages through the default branch's commits by the user, asking with the repo's and user's IDs", async () => {
    const github = fakeGithub({
      graphql: { Attributed: (v) => (v.cursor === null ? page([sha("a"), sha("b")], "p2") : page([sha("c")], null)) },
    });
    const shas = await attributedCommits(fakeClient(github), "s1", "R_tool", ME.id);
    expect([...shas]).toEqual([sha("a"), sha("b"), sha("c")]);
    expect(github.requests.map((r) => [r.variables?.repo, r.variables?.user, r.variables?.cursor])).toEqual([
      ["R_tool", ME.id, null],
      ["R_tool", ME.id, "p2"],
    ]);
  });

  test("keeps only commits whose author GitHub links to the user", async () => {
    const nodes = [
      { oid: sha("a"), author: { user: { id: ME.id } } },
      { oid: sha("b"), author: { user: { id: "U_someone" } } },
      { oid: sha("c"), author: { user: null } },
    ];
    const github = fakeGithub({
      graphql: { Attributed: () => history(nodes, { hasNextPage: false, endCursor: null }) },
    });
    expect([...(await attributedCommits(fakeClient(github), "s1", "R_x", ME.id))]).toEqual([sha("a")]);
  });

  test("gives none for a repo with no default branch", async () => {
    const github = fakeGithub({ graphql: { Attributed: () => ({ data: { node: { defaultBranchRef: null } } }) } });
    expect((await attributedCommits(fakeClient(github), "s1", "R_empty", ME.id)).size).toBe(0);
  });

  test.each([
    ["no repo", { data: { node: null } }, "GitHub didn't return a repo for its commits"],
    ["no history", { data: { node: { defaultBranchRef: { target: {} } } } }, MALFORMED],
    ["an ID that isn't a full SHA", page(["abc"], null), MALFORMED],
    ["a next page with no cursor", history([], { hasNextPage: true, endCursor: null }), MALFORMED],
    ["no page info", { data: { node: { defaultBranchRef: { target: { history: { nodes: [] } } } } } }, MALFORMED],
  ])("stops, naming only the source, on %s", async (_, answer, message) => {
    const github = fakeGithub({ graphql: { Attributed: () => answer } });
    await expect(attributedCommits(fakeClient(github), "s1", "R_x", ME.id)).rejects.toThrow(`source s1: ${message}`);
  });

  test("stops on a page that repeats its cursor, rather than loop", async () => {
    const github = fakeGithub({ graphql: { Attributed: () => page([sha("a")], "same") } });
    await expect(attributedCommits(fakeClient(github), "s1", "R_x", ME.id)).rejects.toThrow(MALFORMED);
    expect(github.requests).toHaveLength(2);
  });

  test("passes on a GraphQL error as the source's failure", async () => {
    const github = fakeGithub({ graphql: { Attributed: () => ({ data: null, errors: [{ type: "FORBIDDEN" }] }) } });
    await expect(attributedCommits(fakeClient(github), "s1", "R_x", ME.id)).rejects.toThrow(
      "source s1: a GraphQL query failed",
    );
  });
});
