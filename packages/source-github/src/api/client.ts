// Tallied's own small GitHub client: GraphQL and a few REST reads over plain fetch, always to https://api.github.com,
// with the source's token in a header. What it handles:
//
// - Rate limits: a 403 or 429 with `retry-after`, or with `x-ratelimit-remaining: 0`, waits as long as GitHub asks
//   (until the reset time it gives); a wait longer than MAX_WAIT_MS fails the read instead. A 429 with neither header
//   waits a minute; a 403 with neither header is a refusal and fails. Each call to GitHub (one REST read, or one GraphQL
//   try, its retries included) sits through at most RATE_LIMIT_WAITS of these waits, counted apart from the retries
//   below. A GraphQL answer with a RATE_LIMITED error gives no reset time, so the query waits one minute, then two, then
//   three (each try a new call), then fails.
// - Passing failures: a 5xx answer, a network error, or a timeout or failure before or while the answer is read, is
//   tried again, up to RETRIES times, with growing waits.
// - Errors: a ClientError says what failed (the HTTP status, or the GraphQL error types) and never the response body,
//   the URL, the query's variables or GitHub's message, since those can hold a private repo's or owner's name.
//
// GitHub's 202 answer ("still computing") comes only from REST statistics endpoints, which Tallied doesn't call: lines
// come from git. A 202 is an error here.

const API = "https://api.github.com";
export const RETRIES = 3;
/** How many rate-limit waits one request sits through before it fails. */
export const RATE_LIMIT_WAITS = 5;
/** The longest single wait for a rate limit; a longer one fails the read instead of holding the run. */
export const MAX_WAIT_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 60_000;
/** Biggest answer read: a page of 100 search results with their reviews fits well inside it. */
export const MAX_RESPONSE_BYTES = 32 * 1024 * 1024;

export class ClientError extends Error {
  override readonly name = "ClientError";
}

export interface ClientOptions {
  readonly token: string;
  readonly fetch?: typeof fetch;
  /** Waits, in milliseconds. Tests pass one that records the wait and returns at once. */
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
  /** The biggest answer read, in bytes. Tests lower it. */
  readonly maxResponseBytes?: number;
}

export interface GraphqlError {
  readonly type?: string;
  readonly path?: readonly (string | number)[];
}

export interface GraphqlAnswer<T> {
  readonly data: T;
  /** Errors GitHub returned alongside data, such as NOT_FOUND for one node in a list. */
  readonly errors: readonly GraphqlError[];
}

export interface Client {
  /** A GraphQL query. Errors that come with no data fail; errors alongside data are returned for the caller to judge. */
  graphql<T>(query: string, variables: Record<string, unknown>): Promise<GraphqlAnswer<T>>;
  /** A REST GET of a path such as /user/repos?per_page=100. */
  rest<T>(path: string): Promise<T>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createClient(options: ClientOptions): Client {
  const get = options.fetch ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const maxBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES;
  const headers = {
    authorization: `Bearer ${options.token}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "tallied",
  };

  async function request(what: string, path: string, init: RequestInit): Promise<unknown> {
    let attempt = 0;
    let waits = 0;
    for (;;) {
      let response: Response;
      try {
        response = await get(`${API}${path}`, {
          ...init,
          headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
          redirect: "error",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch {
        if (attempt < RETRIES) {
          await sleep(backoff(attempt++));
          continue;
        }
        throw new ClientError(`${what} failed: no answer from GitHub after ${RETRIES + 1} tries`);
      }
      const wait = rateLimitWait(response, now());
      if (wait !== undefined) {
        await response.body?.cancel();
        if (wait > MAX_WAIT_MS) throw new ClientError(`${what} failed: rate limited for longer than the run waits`);
        if (waits < RATE_LIMIT_WAITS) {
          waits++;
          await sleep(wait);
          continue;
        }
        throw new ClientError(`${what} failed: still rate limited after waiting`);
      }
      if (response.status >= 500 && attempt < RETRIES) {
        await response.body?.cancel();
        await sleep(backoff(attempt++));
        continue;
      }
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new ClientError(`${what} failed: GitHub answered ${response.status}`);
      }
      let text: string;
      try {
        text = await readCapped(response, what, maxBytes);
      } catch (error) {
        if (error instanceof ClientError) throw error;
        // The answer was cut off, or timed out, while it was read.
        if (attempt < RETRIES) {
          await sleep(backoff(attempt++));
          continue;
        }
        throw new ClientError(`${what} failed: GitHub's answer was cut off ${RETRIES + 1} times`);
      }
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new ClientError(`${what} failed: GitHub's answer wasn't JSON`);
      }
    }
  }

  return {
    async graphql<T>(query: string, variables: Record<string, unknown>): Promise<GraphqlAnswer<T>> {
      for (let attempt = 0; ; attempt++) {
        const body = (await request("a GraphQL query", "/graphql", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query, variables }),
        })) as { data?: T | null; errors?: unknown };
        const errors = Array.isArray(body.errors) ? body.errors.map(errorShape) : [];
        if (errors.some((error) => error.type === "RATE_LIMITED") && attempt < RETRIES) {
          await sleep(Math.min(MAX_WAIT_MS, 60_000 * (attempt + 1)));
          continue;
        }
        if (body.data === undefined || body.data === null) {
          throw new ClientError(`a GraphQL query failed: ${describeErrors(errors)}`);
        }
        return { data: body.data, errors };
      }
    },
    async rest<T>(path: string): Promise<T> {
      if (!path.startsWith("/") || path.startsWith("//")) throw new ClientError("a REST path must start with one /");
      return (await request("a REST read", path, { method: "GET" })) as T;
    },
  };
}

/** Only the error's type and path: GitHub's message can quote a name from the query. */
function errorShape(error: unknown): GraphqlError {
  const { type, path } = (error ?? {}) as { type?: unknown; path?: unknown };
  return {
    ...(typeof type === "string" && /^[A-Z_]{1,40}$/.test(type) ? { type } : {}),
    ...(Array.isArray(path) ? { path: path.filter((p) => typeof p === "number" || typeof p === "string") } : {}),
  };
}

export function describeErrors(errors: readonly GraphqlError[]): string {
  const types = [...new Set(errors.map((error) => error.type ?? "UNKNOWN"))];
  return types.length === 0 ? "no data and no error" : `GitHub returned ${types.join(", ")}`;
}

function backoff(attempt: number): number {
  return 1000 * 2 ** attempt;
}

/** How long to wait before trying again, or undefined when the answer isn't a rate limit. */
export function rateLimitWait(response: Response, nowMs: number): number | undefined {
  if (response.status !== 403 && response.status !== 429) return undefined;
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter !== null && /^\d{1,6}$/.test(retryAfter)) return Number(retryAfter) * 1000;
  if (response.headers.get("x-ratelimit-remaining") === "0") {
    const reset = response.headers.get("x-ratelimit-reset");
    if (reset !== null && /^\d{1,12}$/.test(reset)) return Math.max(1000, Number(reset) * 1000 - nowMs + 1000);
    return 60_000;
  }
  // A 429 is always a rate limit, so with neither header it waits a minute, as GitHub's docs advise. A 403 with neither
  // header is a refusal (a missing permission, say), so it isn't waited out.
  return response.status === 429 ? 60_000 : undefined;
}

async function readCapped(response: Response, what: string, maxBytes: number): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared > maxBytes) {
    await response.body?.cancel();
    throw new ClientError(`${what} failed: GitHub's answer was too large`);
  }
  const reader = response.body?.getReader();
  if (reader === undefined) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new ClientError(`${what} failed: GitHub's answer was too large`);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
