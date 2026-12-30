// The dashboard's requests to GitHub's API with the owner's sign-in token, shared by Settings' read (settings-remote.ts),
// its save (settings-save.ts) and the Overview's Approve and run (approve.ts): one repo's address under api.github.com, the same headers, no cache, no redirects,
// plus, for Names and reviews, whether an account by a login exists (accountOf),
// and each way a request fails turned into a problem the page can show, naming no value. The token goes in the
// Authorization header to api.github.com and nowhere else; the page's security policy allows no other API.

import { GITHUB_LOGIN } from "@tallied/core";
import type { Site } from "./site.ts";

/** A request's failure: what to tell the reader, and whether GitHub refused the token, so the page signs out. */
export class GitHubProblem extends Error {
  readonly signedOut: boolean;
  constructor(message: string, signedOut = false) {
    super(message);
    this.signedOut = signedOut;
  }
}

/** Says a 403 or 404 on a step: what the sign-in App may be missing for it. */
export type Refused = (step: string) => string;

/** The default for a read: the App isn't installed, or GitHub is limiting requests. */
export const READ_REFUSED: Refused = (step) =>
  `GitHub refused ${step}: check the sign-in App is installed on this repo, or try again later.`;

/** How a request is made: its method and JSON body, what it accepts, what a 403 or 404 means, and the most to read. */
export interface Options {
  readonly method?: string;
  readonly body?: unknown;
  readonly accept?: string;
  readonly refused?: Refused;
  /** The largest answer read in, and what to say past it: refused by its length before reading where GitHub gives one. */
  readonly limit?: { readonly bytes: number; readonly problem: string };
}

/** Every request's headers and settings: the token for api.github.com only, no cache, no redirects. */
function requestInit(token: string, accept = "application/vnd.github+json", json = false): RequestInit {
  return {
    headers: {
      accept,
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      ...(json ? { "content-type": "application/json" } : {}),
    },
    cache: "no-store",
    redirect: "error",
  };
}

/** Makes one request for a step and returns its answer, or throws a GitHubProblem. */
export type Send = (step: string, path: string, init?: Options) => Promise<Answer>;

/** A step's answer: the status and its text, read whole. */
export interface Answer {
  readonly status: number;
  readonly text: string;
}

/**
 * A client for the repo the page is served from, or a problem when the page isn't on a github.io address, where the
 * repo is known. `send` makes one request and returns its answer, or throws a GitHubProblem.
 */
export function repoClient(
  site: Site,
  token: string,
  fetcher: typeof fetch,
): { readonly ok: true; readonly send: Send } | { readonly ok: false; readonly problem: string } {
  if (site.owner === undefined || site.repo === undefined) {
    return {
      ok: false,
      problem: "The dashboard reaches tallied.yml only on a github.io address, where it knows the repo.",
    };
  }
  const repo = `https://api.github.com/repos/${encodeURIComponent(site.owner)}/${encodeURIComponent(site.repo)}`;
  const send = async (step: string, path: string, init: Options = {}): Promise<Answer> => {
    let response: Response;
    try {
      response = await fetcher(`${repo}${path}`, {
        ...requestInit(token, init.accept, init.body !== undefined),
        method: init.method ?? "GET",
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      });
    } catch {
      throw new GitHubProblem("GitHub couldn't be reached. Check your connection, then try again.");
    }
    if (response.status === 401) {
      throw new GitHubProblem("Your sign-in has ended. Sign in again to edit Settings.", true);
    }
    if (response.status === 403 || response.status === 404) {
      throw new GitHubProblem((init.refused ?? READ_REFUSED)(step));
    }
    if (!response.ok) throw new GitHubProblem(`GitHub answered ${response.status} to ${step}. Try again in a minute.`);
    const { limit } = init;
    const length = Number(response.headers.get("content-length"));
    if (limit !== undefined && Number.isFinite(length) && length > limit.bytes) throw new GitHubProblem(limit.problem);
    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new GitHubProblem("GitHub's answer stopped partway. Try again.");
    }
    if (limit !== undefined && new TextEncoder().encode(text).length > limit.bytes)
      throw new GitHubProblem(limit.problem);
    return { status: response.status, text };
  };
  return { ok: true, send };
}

/** An answer's JSON object, or a problem naming the step. */
export function objectOf(step: string, answer: Answer): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(answer.text);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Not JSON: refused below.
  }
  throw new GitHubProblem(`GitHub's answer to ${step} wasn't readable. Try again.`);
}

/** How long a login lookup waits for GitHub before it counts as unanswered. */
const LOOKUP_TIMEOUT_MS = 10_000;

/** What a login lookup found: a user or an organization, no account, or why GitHub couldn't say. */
export type AccountCheck =
  | { readonly state: "found"; readonly kind: "user" | "organization" }
  | { readonly state: "none" }
  | { readonly state: "unknown"; readonly problem: string };

/**
 * Whether a GitHub account by this login exists, and whether it's a user or an organization: for Names and reviews'
 * owner field. Only a login in GitHub's form is asked about, and only api.github.com, with the sign-in token, which
 * GitHub's public account lookup doesn't need but counts against the signed-in owner's larger limit. Its answer is
 * read for its type only.
 */
export async function accountOf(
  login: string,
  token: string,
  fetcher: typeof fetch = fetch,
  /** How long to wait for the whole answer, its body included; tests pass a shorter one. */
  timeoutMs = LOOKUP_TIMEOUT_MS,
): Promise<AccountCheck> {
  if (!GITHUB_LOGIN.test(login)) return { state: "none" };
  // A stalled answer, or a body that stops partway, ends as one GitHub couldn't give, so Add, which waits for it,
  // isn't held up for long.
  const stop = new AbortController();
  const stalled = setTimeout(() => stop.abort(), timeoutMs);
  const unreached: AccountCheck = { state: "unknown", problem: "GitHub couldn't be reached to check it." };
  try {
    let response: Response;
    try {
      response = await fetcher(`https://api.github.com/users/${encodeURIComponent(login)}`, {
        ...requestInit(token),
        signal: stop.signal,
      });
    } catch {
      return unreached;
    }
    if (response.status === 404) return { state: "none" };
    if (response.status === 401)
      return { state: "unknown", problem: "Your sign-in has ended, so GitHub wouldn't say." };
    if (!response.ok) return { state: "unknown", problem: `GitHub answered ${response.status} when asked about it.` };
    try {
      const type: unknown = ((await response.json()) as { type?: unknown }).type;
      if (type === "User") return { state: "found", kind: "user" };
      if (type === "Organization") return { state: "found", kind: "organization" };
    } catch {
      if (stop.signal.aborted) return unreached;
      // Not JSON: said below.
    }
    return { state: "unknown", problem: "GitHub's answer about it wasn't readable." };
  } finally {
    clearTimeout(stalled);
  }
}

/** What a repo lookup found: a public repo, one GitHub shows as private, no repo this sign-in can see, or why it couldn't say. */
export type RepoCheck =
  | { readonly state: "public" | "private" | "none" }
  | { readonly state: "unknown"; readonly problem: string };

const PUBLIC_REPO = /^[A-Za-z0-9](?:-?[A-Za-z0-9]){0,38}\/(?!\.\.?$)[A-Za-z0-9._-]{1,100}$/;

/**
 * Whether a repo by this owner/name is public on GitHub: for the Groups section, which adds a public repo by name and a
 * private one only by its ID. Only a name in GitHub's form is asked about, and only api.github.com, with the sign-in
 * token. GitHub answers 404 for a private repo the sign-in can't see, so "none" means not found or not public. Its
 * answer is read for whether the repo is private only.
 */
export async function repoOf(
  name: string,
  token: string,
  fetcher: typeof fetch = fetch,
  /** How long to wait for the whole answer, its body included; tests pass a shorter one. */
  timeoutMs = LOOKUP_TIMEOUT_MS,
): Promise<RepoCheck> {
  if (!PUBLIC_REPO.test(name)) return { state: "none" };
  const [owner = "", repo = ""] = name.split("/");
  const stop = new AbortController();
  const stalled = setTimeout(() => stop.abort(), timeoutMs);
  const unreached: RepoCheck = { state: "unknown", problem: "GitHub couldn't be reached to check it." };
  try {
    let response: Response;
    try {
      response = await fetcher(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
        { ...requestInit(token), signal: stop.signal },
      );
    } catch {
      return unreached;
    }
    if (response.status === 404) return { state: "none" };
    if (response.status === 401)
      return { state: "unknown", problem: "Your sign-in has ended, so GitHub wouldn't say." };
    if (!response.ok) return { state: "unknown", problem: `GitHub answered ${response.status} when asked about it.` };
    try {
      const isPrivate: unknown = ((await response.json()) as { private?: unknown }).private;
      if (isPrivate === false) return { state: "public" };
      if (isPrivate === true) return { state: "private" };
    } catch {
      if (stop.signal.aborted) return unreached;
      // Not JSON: said below.
    }
    return { state: "unknown", problem: "GitHub's answer about it wasn't readable." };
  } finally {
    clearTimeout(stalled);
  }
}
