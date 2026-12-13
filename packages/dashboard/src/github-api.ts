// The dashboard's requests to GitHub's API with the owner's sign-in token, shared by Settings' read (settings-remote.ts),
// its save (settings-save.ts) and the Overview's Approve and run (approve.ts): one repo's address under api.github.com, the same headers, no cache, no redirects,
// and each way a request fails turned into a problem the page can show, naming no value. The token goes in the
// Authorization header to api.github.com and nowhere else; the page's security policy allows no other API.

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
        method: init.method ?? "GET",
        headers: {
          accept: init.accept ?? "application/vnd.github+json",
          authorization: `Bearer ${token}`,
          "x-github-api-version": "2022-11-28",
          ...(init.body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        cache: "no-store",
        redirect: "error",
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
