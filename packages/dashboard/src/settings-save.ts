// Saves Settings' draft as a pull request on the Tallied repo, with the sign-in token (github-api.ts makes each
// request): a new branch from the default branch, tallied.yml committed to it, and a PR back, which the owner reviews
// and merges on GitHub. The default branch's commit is read first and tallied.yml is read at that commit, which must
// still be the text the draft was opened from; otherwise someone changed it since, and saving would undo their change,
// so Save refuses before writing anything. A branch made before a later step fails is deleted again, or, when that
// fails too, named in the problem so the owner can delete it. Signing out doesn't stop a save already under way,
// which finishes with the token it started with; the page just stops showing it. Only
// api.github.com is asked, about this one repo. Every failure ends in a problem the page can show, naming no value.

import { MAX_CONFIG_BYTES } from "@tallied/core/read-config";
import { GitHubProblem, type Options, objectOf, repoClient, type Send } from "./github-api.ts";
import { NAMES } from "./settings-labels.ts";
import { byKind, MARK_HEADINGS, MARK_NOTES, type Mark } from "./settings-marks.ts";
import { TOO_LARGE } from "./settings-remote.ts";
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
  /** The draft's marks (settings-marks.ts), which the PR's text lists under each mark's heading. */
  readonly marks: readonly Mark[];
}

const COMMIT_MESSAGE = "chore(settings): update tallied.yml from the dashboard's Settings";
const PR_LEAD =
  "Changed in the dashboard's Settings and checked there as the run checks it. The run uses it once this is merged.";

/**
 * The PR's text: what it is, then each marked change under its mark's heading, by Settings' names and places only
 * (settings-marks.ts never puts a node ID or a private repo's name in one). A change that waits is held by the run
 * until the owner approves it, which the text says.
 */
export function pullRequestBody(marks: readonly Mark[]): string {
  const parts = [PR_LEAD];
  for (const group of byKind(marks)) {
    const items = group.marks.map((mark) => `- ${inMarkdown(mark)}`).join("\n");
    parts.push(`### ${MARK_HEADINGS[group.kind]}\n\n${items}\n\n${MARK_NOTES[group.kind]}`);
  }
  return parts.join("\n\n");
}

/**
 * A mark's words for the PR's Markdown: an excluded path as typed, and a group's label, go in a code span, so GitHub
 * shows `docs/**` as written rather than as emphasis, and neither can make a link or a mention.
 */
function inMarkdown(mark: Mark): string {
  // A group's label is free text: each the mark names goes in a code span, in the order its words name them. A group's
  // mark starts "Group ", so the first label is looked for after that word, not in it.
  if (mark.labels !== undefined) {
    let text = mark.text;
    let from = text.startsWith("Group ") ? "Group ".length : 0;
    for (const label of mark.labels) {
      const at = text.indexOf(label, from);
      if (at < 0) continue;
      const span = codeSpan(label);
      text = `${text.slice(0, at)}${span}${text.slice(at + label.length)}`;
      from = at + span.length;
    }
    return text;
  }
  // An excluded path's mark reads "Excluded paths: <path> …", so the path is at a known place: no search, which could
  // find it inside the label instead.
  const lead = `${NAMES.exclude}: `;
  if (mark.path === undefined || !mark.text.startsWith(`${lead}${mark.path}`)) return mark.text;
  return `${lead}${codeSpan(mark.path)}${mark.text.slice(lead.length + mark.path.length)}`;
}

/** Text as a Markdown code span: fenced by one more backtick than its longest run, spaced where it starts or ends with one. */
export function codeSpan(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  // Markdown drops one space from each end of a span that starts and ends with one, so such text is padded too.
  const spaced = text.startsWith(" ") && text.endsWith(" ") && text.trim() !== "";
  const pad = text.startsWith("`") || text.endsWith("`") || spaced ? " " : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

/**
 * The most Save reads when it reads tallied.yml again: the run's own limit as base64 (GitHub breaks it into lines),
 * with room for the JSON around it. Anything larger isn't a tallied.yml Settings could have opened.
 */
export const SAVE_READ_LIMIT = Math.ceil((MAX_CONFIG_BYTES * 4) / 3) + 64 * 1024;

/** What a 403 or 404 means for a step that writes: the App can't write, or GitHub is limiting requests. */
const WRITE_REFUSED = (step: string) =>
  `GitHub refused ${step}: check the sign-in App can write this repo's contents and pull requests, or try again later.`;

/** Saves the draft as a pull request: its address, or the problem. */
export async function saveAsPullRequest(request: SaveRequest, fetcher: typeof fetch = fetch): Promise<Saved> {
  const client = repoClient(request.site, request.token, fetcher);
  if (!client.ok) return { ok: false, problem: client.problem, signedOut: false };
  const { send } = client;
  const json = async (step: string, path: string, init?: Options) => objectOf(step, await send(step, path, init));
  let branch: string | undefined;
  try {
    const about = await json("reading the repo", "");
    const base = typeof about.default_branch === "string" ? about.default_branch : "";
    if (base === "") throw new GitHubProblem("GitHub didn't say which branch is the repo's default.");
    // The commit first, then the file at that commit: the file compared, the branch's start and the blob replaced
    // all come from one state of the repo.
    const head = await json(
      "reading the default branch",
      `/git/ref/heads/${base.split("/").map(encodeURIComponent).join("/")}`,
    );
    const commit = (head.object as { sha?: unknown } | undefined)?.sha;
    if (typeof commit !== "string" || !/^[0-9a-f]{40}$/.test(commit)) {
      throw new GitHubProblem("GitHub didn't give the default branch's commit.");
    }
    const file = await json("reading tallied.yml", `/contents/tallied.yml?ref=${commit}`, {
      limit: { bytes: SAVE_READ_LIMIT, problem: TOO_LARGE },
    });
    if (typeof file.sha !== "string" || typeof file.content !== "string") {
      throw new GitHubProblem("GitHub didn't give tallied.yml as a file.");
    }
    const current = fromBase64(file.content);
    if (current === undefined) {
      throw new GitHubProblem("GitHub's copy of tallied.yml wasn't readable, so Settings didn't save over it.");
    }
    if (current !== request.original) {
      throw new GitHubProblem(
        "tallied.yml changed on GitHub since Settings opened it, so saving would undo that change. Discard to read it again, then make your edits again.",
      );
    }
    const name = branchName(request.now);
    await send("making the branch", "/git/refs", {
      method: "POST",
      body: { ref: `refs/heads/${name}`, sha: commit },
      refused: WRITE_REFUSED,
    });
    branch = name;
    await send("committing tallied.yml", "/contents/tallied.yml", {
      method: "PUT",
      body: { message: COMMIT_MESSAGE, content: toBase64(request.text), sha: file.sha, branch: name },
      refused: WRITE_REFUSED,
    });
    const pull = await json("opening the pull request", "/pulls", {
      method: "POST",
      body: { title: "Update tallied.yml from Settings", head: name, base, body: pullRequestBody(request.marks) },
      refused: WRITE_REFUSED,
    });
    const url = typeof pull.html_url === "string" ? pull.html_url : "";
    // Only a page on github.com is linked to.
    if (!url.startsWith("https://github.com/")) {
      throw new GitHubProblem(
        "GitHub opened the pull request but gave no address for it on github.com. Look for it on GitHub.",
      );
    }
    branch = undefined;
    return { ok: true, url };
  } catch (error) {
    // A branch this save made and couldn't remove is named, so the owner can delete it on GitHub.
    const left =
      branch !== undefined && !(await removeBranch(send, branch))
        ? ` The branch ${branch} was left on GitHub: delete it there.`
        : "";
    if (error instanceof GitHubProblem) {
      // A sign-in that ended drops the draft with it (app.tsx's sign out), so the message says the draft is gone.
      const problem = error.signedOut
        ? "Your sign-in ended before Settings could save, so the draft wasn't saved. Sign in again to edit Settings."
        : error.message;
      return { ok: false, problem: problem + left, signedOut: error.signedOut };
    }
    console.error(error);
    return { ok: false, problem: `Saving didn't work. Try again.${left}`, signedOut: false };
  }
}

/** Deletes a branch a save made before a later step failed, so a retry doesn't leave one behind: whether it went. */
async function removeBranch(send: Send, branch: string): Promise<boolean> {
  try {
    await send("removing the unused branch", `/git/refs/heads/${branch}`, { method: "DELETE" });
    return true;
  } catch {
    return false;
  }
}

/**
 * The branch a save makes: `tallied-settings-` and the time, to the second, in UTC. Not under `tallied/`: the run's data
 * branch is `tallied`, and git can't hold a branch and branches under its name side by side.
 */
export function branchName(now: Date): string {
  return `tallied-settings-${now.toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-")}`;
}

/** UTF-8 text as base64, in pieces so a large file doesn't overflow the call stack. */
export function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** GitHub's base64 (with line breaks) as UTF-8 text; undefined when it isn't base64 or UTF-8. */
export function fromBase64(content: string): string | undefined {
  try {
    const binary = atob(content.replace(/\s/g, ""));
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch {
    return undefined;
  }
}
