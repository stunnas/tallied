// A stand-in for api.github.com in tests: it answers GraphQL queries by operation name and REST reads by path, from
// saved answers shaped like GitHub's real ones (the code's queries were run against the live API on public data on
// 2026-12-03, and the answers here follow the shapes that came back), and records every request. Only tests import it.

import { createClient } from "./client.ts";

export type GraphqlHandler = (variables: Record<string, unknown>) => unknown;
export type Answer = { status?: number; headers?: Record<string, string>; body: unknown } | "network-error";

export interface FakeGithub {
  readonly fetch: typeof fetch;
  readonly requests: { url: string; operation?: string; variables?: Record<string, unknown>; auth?: string }[];
  readonly waits: number[];
}

export function fakeGithub(options: {
  graphql?: Record<string, GraphqlHandler>;
  rest?: Record<string, unknown>;
  /** Answers given, in order, before the handlers: for failures and rate limits. */
  queue?: Answer[];
}): FakeGithub {
  const requests: FakeGithub["requests"] = [];
  const waits: number[] = [];
  const queue = [...(options.queue ?? [])];
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const record: FakeGithub["requests"][number] = {
      url,
      ...(headers.authorization ? { auth: headers.authorization } : {}),
    };
    let body: unknown;
    if (init?.method === "POST") {
      const parsed = JSON.parse(String(init.body)) as { query: string; variables: Record<string, unknown> };
      const operation = /query\s+(\w+)/.exec(parsed.query)?.[1] ?? "";
      record.operation = operation;
      record.variables = parsed.variables;
      requests.push(record);
      const next = queue.shift();
      if (next !== undefined) return respond(next);
      const handler = options.graphql?.[operation];
      if (handler === undefined)
        return respond({ status: 200, body: { data: null, errors: [{ type: "NO_HANDLER" }] } });
      body = handler(parsed.variables);
      return respond({ status: 200, body });
    }
    requests.push(record);
    const next = queue.shift();
    if (next !== undefined) return respond(next);
    const path = url.replace("https://api.github.com", "");
    if (!(path in (options.rest ?? {}))) return respond({ status: 404, body: { message: "Not Found" } });
    return respond({ status: 200, body: options.rest?.[path] });
  }) as typeof fetch;
  return { fetch: fetchFn, requests, waits };
}

function respond(answer: Answer): Response {
  if (answer === "network-error") throw new TypeError("fetch failed");
  return new Response(typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body), {
    status: answer.status ?? 200,
    headers: { "content-type": "application/json", ...answer.headers },
  });
}

/** A client over a fake GitHub that waits no real time. */
export function fakeClient(github: FakeGithub) {
  return createClient({
    token: "test-token",
    fetch: github.fetch,
    sleep: async (ms) => {
      github.waits.push(ms);
    },
    now: () => Date.parse("2026-12-03T12:00:00Z"),
  });
}

/** One page of a search answer. */
export function searchPage(nodes: unknown[], issueCount = nodes.length, endCursor: string | null = null) {
  return { data: { search: { issueCount, pageInfo: { hasNextPage: endCursor !== null, endCursor }, nodes } } };
}

export const ME = { login: "octo-cat", id: "U_kgDOAAAAAQ", databaseId: 1001, createdAt: "2020-01-15T08:00:00Z" };
export const ORG = { login: "acme-labs", id: "O_kgDOAAAAAg", databaseId: 2002 };

/** A repo node as GraphQL gives it. */
export function repoNode(id: string, name: string, extra: Record<string, unknown> = {}) {
  const ownerDatabaseId = name.startsWith(`${ORG.login}/`) ? ORG.databaseId : ME.databaseId;
  return {
    id,
    databaseId: Number(id.replace(/\D/g, "")) || 1,
    nameWithOwner: name,
    isPrivate: false,
    isFork: false,
    isArchived: false,
    isEmpty: false,
    stargazerCount: 0,
    forkCount: 0,
    createdAt: "2024-01-01T00:00:00Z",
    pushedAt: "2026-11-01T00:00:00Z",
    owner: { id: ownerDatabaseId === ORG.databaseId ? ORG.id : ME.id, databaseId: ownerDatabaseId },
    ...extra,
  };
}

/** The repository part of a search result. */
export function repoRef(id: string, ownerDatabaseId = ME.databaseId, isPrivate = false) {
  return { repository: { id, isPrivate, owner: { databaseId: ownerDatabaseId } } };
}
