// Saves Settings' draft as a pull request on the Tallied repo, with the sign-in token: a new branch from the default
// branch, tallied.yml committed to it, and a PR back, which the owner reviews and merges on GitHub. Before anything is
// written, the file on the default branch is read again and must still be the text the draft was opened from;
// otherwise someone changed it since, and saving would undo their change, so Save refuses. Only api.github.com is
// asked, about this one repo (site.ts reads it from the github.io address). Every failure ends in a problem the page
// can show, naming no value.

import type { Site } from "./site.ts";

export type Saved =
  | { readonly ok: true; readonly url: string }
  | {
      readonly ok: false;
      readonly problem: string;
      /** Whether GitHub refused the token, so the page signs out. */
      readonly signedOut: boolean;
    };

/** What's needed to save: the repo, the token, the text as opened and the text to save. */
export interface SaveRequest {
  readonly site: Site;
  readonly token: string;
  readonly original: string;
  readonly text: string;
  /** When the save is made, for the branch's name. */
  readonly now: Date;
}

/** A step's failure, carried out of the steps as the problem to show. */
class SaveError extends Error {
  readonly signedOut: boolean;
  constructor(message: string, signedOut = false) {
    super(message);
    this.signedOut = signedOut;
  }
}

const COMMIT_MESSAGE = "chore(settings): update tallied.yml from the dashboard's Settings";
const PR_BODY =
  "Changed in the dashboard's Settings and checked there as the run checks it. The run uses it once this is merged.";

/** Saves the draft as a pull request: its address, or the problem. */
export async function saveAsPullRequest(request: SaveRequest, fetcher: typeof fetch = fetch): Promise<Saved> {
  const { site, token } = request;
  if (site.owner === undefined || site.repo === undefined) {
    return {
      ok: false,
      problem: "Settings can only save on a github.io address, where it knows the repo.",
      signedOut: false,
    };
  }
  const repo = `https://api.github.com/repos/${encodeURIComponent(site.owner)}/${encodeURIComponent(site.repo)}`;
  const github = async (step: string, path: string, init: RequestInit = {}): Promise<Record<string, unknown>> => {
    let response: Response;
    try {
      response = await fetcher(`${repo}${path}`, {
        ...init,
        headers: {
          accept: "application/vnd.github+json",
          authorization: `Bearer ${token}`,
          "x-github-api-version": "2022-11-28",
          ...(init.body === undefined ? {} : { "content-type": "application/json" }),
        },
        cache: "no-store",
        redirect: "error",
      });
    } catch {
      throw new SaveError("GitHub couldn't be reached. Check your connection, then save again.");
    }
    if (response.status === 401) {
      throw new SaveError("Your sign-in has ended. Sign in again, then save: the draft is kept until you leave.", true);
    }
    if (response.status === 403 || response.status === 404) {
      throw new SaveError(
        `GitHub refused ${step}: check the sign-in App can write this repo's contents and pull requests, or try again later.`,
      );
    }
    if (!response.ok) throw new SaveError(`GitHub answered ${response.status} to ${step}. Try again in a minute.`);
    try {
      return (await response.json()) as Record<string, unknown>;
    } catch {
      throw new SaveError(`GitHub's answer to ${step} wasn't readable. Try again.`);
    }
  };
  try {
    const about = await github("reading the repo", "");
    const base = typeof about.default_branch === "string" ? about.default_branch : "";
    if (base === "") throw new SaveError("GitHub didn't say which branch is the repo's default.");
    const file = await github("reading tallied.yml", `/contents/tallied.yml?ref=${encodeURIComponent(base)}`);
    if (typeof file.sha !== "string" || typeof file.content !== "string") {
      throw new SaveError("GitHub didn't give tallied.yml as a file.");
    }
    if (fromBase64(file.content) !== request.original) {
      throw new SaveError(
        "tallied.yml changed on GitHub since Settings opened it, so saving would undo that change. Discard to read it again, then make your edits again.",
      );
    }
    const head = await github("reading the default branch", `/git/ref/heads/${encodeURIComponent(base)}`);
    const commit = (head.object as { sha?: unknown } | undefined)?.sha;
    if (typeof commit !== "string") throw new SaveError("GitHub didn't give the default branch's commit.");
    const branch = branchName(request.now);
    await github("making the branch", "/git/refs", {
      method: "POST",
      body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit }),
    });
    await github("committing tallied.yml", "/contents/tallied.yml", {
      method: "PUT",
      body: JSON.stringify({ message: COMMIT_MESSAGE, content: toBase64(request.text), sha: file.sha, branch }),
    });
    const pull = await github("opening the pull request", "/pulls", {
      method: "POST",
      body: JSON.stringify({ title: "Update tallied.yml from Settings", head: branch, base, body: PR_BODY }),
    });
    const url = typeof pull.html_url === "string" ? pull.html_url : "";
    if (!url.startsWith("https://github.com/"))
      throw new SaveError("GitHub opened the pull request but gave no address for it.");
    return { ok: true, url };
  } catch (error) {
    if (error instanceof SaveError) return { ok: false, problem: error.message, signedOut: error.signedOut };
    return { ok: false, problem: "Saving didn't work. Try again.", signedOut: false };
  }
}

/** The branch a save makes: `tallied/settings-` and the time, to the second, in UTC. */
export function branchName(now: Date): string {
  return `tallied/settings-${now.toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-")}`;
}

/** UTF-8 text as base64, in pieces so a large file doesn't overflow the call stack. */
export function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** GitHub's base64 (with line breaks) as UTF-8 text; undefined when it isn't base64. */
export function fromBase64(content: string): string | undefined {
  try {
    const binary = atob(content.replace(/\s/g, ""));
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch {
    return undefined;
  }
}
