// The user's PRs, reviews and issues, read with GitHub's search, which sees every repo the token can. Each record keeps
// only what a v1 metric reads: times, states, sizes and counts, plus identifiers: the repo's node ID, privacy and
// owner's account number, and the PR's or issue's own node ID. These identify private work, so they stay in memory and
// only core's publishing rules decide what of them is shown. No title, body, number, branch, comment text or other
// person's login is kept.
//
// Search gives at most 1,000 results for one query, so a read splits its time span: a window whose count is over 1,000
// is halved, down to one hour, and a window that still has more fails the read rather than leaving results out. Within
// one PR, lists are capped: at most REVIEWS_PER_PR of the user's reviews are kept, and the first other reviewer is
// looked for among its first FIRST_REVIEWS reviews. Any error GitHub sends with a page of results fails the read. Where
// a read looks: one owner's repos (`user:` or `org:`), or every repo except the given owners', for repos the user
// doesn't own; the caller makes sure each repo is read once.

import { GITHUB_LOGIN } from "@tallied/core";
import type { Client } from "./client.ts";
import { query, SourceError } from "./errors.ts";

export interface RepoRef {
  readonly repo: string;
  readonly repoPrivate: boolean;
  readonly ownerDatabaseId: number;
}

export interface GithubPullRequest extends RepoRef {
  readonly id: string;
  readonly createdAt: string;
  readonly mergedAt: string | undefined;
  readonly closedAt: string | undefined;
  readonly state: "OPEN" | "CLOSED" | "MERGED";
  readonly draft: boolean;
  readonly additions: number;
  readonly deletions: number;
  readonly changedFiles: number;
  /** When it was opened, or last marked ready for review, for time to first review. */
  readonly readyAt: string;
  /** When someone other than the user first reviewed it, looked for among its first FIRST_REVIEWS reviews. */
  readonly firstReviewAt: string | undefined;
  readonly reviews: number;
  readonly comments: number;
}

export interface GithubReview extends RepoRef {
  /** The reviewed PR's node ID: one PR can have several of the user's reviews. */
  readonly pullRequest: string;
  readonly submittedAt: string;
  readonly state: "APPROVED" | "CHANGES_REQUESTED" | "COMMENTED" | "DISMISSED";
  readonly comments: number;
  /** When the PR was opened, or last marked ready for review, for time to first response. */
  readonly pullRequestReadyAt: string;
}

export interface GithubIssue extends RepoRef {
  readonly id: string;
  readonly createdAt: string;
  readonly closedAt: string | undefined;
}

export interface ActivityLists {
  readonly pullRequests: readonly GithubPullRequest[];
  readonly reviews: readonly GithubReview[];
  readonly issues: readonly GithubIssue[];
}

export type Scope =
  | { readonly owner: { readonly login: string; readonly kind: "User" | "Organization" } }
  | { readonly exceptOwners: readonly { readonly login: string; readonly kind: "User" | "Organization" }[] };

export interface ReadOptions {
  readonly login: string;
  readonly scope: Scope;
  /** The span read: from (usually the account's creation) to (now). */
  readonly from: Date;
  readonly to: Date;
}

const SEARCH_LIMIT = 1000;
const SMALLEST_WINDOW_MS = 60 * 60 * 1000;
/** How many of a PR's reviews are read to find the first one by someone other than the user. */
const FIRST_REVIEWS = 20;
/** How many of the user's own reviews on one PR are kept. */
const REVIEWS_PER_PR = 100;

const REPO_REF = "repository { id isPrivate owner { ... on User { databaseId } ... on Organization { databaseId } } }";

interface RepoRefNode {
  // Typed as GitHub might send it: anything but false counts as private.
  repository: { id: string; isPrivate: boolean | null | undefined; owner: { databaseId: number } };
}

/** The last time a PR was marked ready for review, read with each PR so its wait can be timed from then. */
const READY_FOR_REVIEW =
  "timelineItems(last: 1, itemTypes: [READY_FOR_REVIEW_EVENT]) { nodes { ... on ReadyForReviewEvent { createdAt } } }";

/** When a PR became ready: the last time it left draft, or its opening if it never was a draft. */
function readyAtOf(node: { createdAt: string; timelineItems: { nodes: ({ createdAt: string } | null)[] } }): string {
  return node.timelineItems.nodes.find((item) => item !== null)?.createdAt ?? node.createdAt;
}

export async function pullRequests(client: Client, label: string, options: ReadOptions): Promise<GithubPullRequest[]> {
  const login = options.login.toLowerCase();
  type Node = RepoRefNode & {
    id: string;
    createdAt: string;
    mergedAt: string | null;
    closedAt: string | null;
    state: GithubPullRequest["state"];
    isDraft: boolean;
    additions: number;
    deletions: number;
    changedFiles: number;
    reviews: { totalCount: number; nodes: ({ submittedAt: string | null; author: { login: string } | null } | null)[] };
    comments: { totalCount: number };
    timelineItems: { nodes: ({ createdAt: string } | null)[] };
  };
  const nodes = await search<Node>(
    client,
    label,
    "is:pr",
    `author:${options.login}`,
    options,
    `
    ... on PullRequest { id createdAt mergedAt closedAt state isDraft additions deletions changedFiles ${REPO_REF}
      reviews(first: ${FIRST_REVIEWS}) { totalCount nodes { submittedAt author { login } } }
      comments { totalCount }
      ${READY_FOR_REVIEW} }`,
  );
  return nodes.map((node) => ({
    ...refOf(node),
    id: node.id,
    createdAt: node.createdAt,
    mergedAt: node.mergedAt ?? undefined,
    closedAt: node.closedAt ?? undefined,
    state: node.state,
    draft: node.isDraft,
    additions: node.additions,
    deletions: node.deletions,
    changedFiles: node.changedFiles,
    readyAt: readyAtOf(node),
    firstReviewAt:
      node.reviews.nodes.find((review) => review?.submittedAt && review.author?.login.toLowerCase() !== login)
        ?.submittedAt ?? undefined,
    reviews: node.reviews.totalCount,
    comments: node.comments.totalCount,
  }));
}

export async function reviews(client: Client, label: string, options: ReadOptions): Promise<GithubReview[]> {
  type ReviewNode = { submittedAt: string | null; state: string; comments: { totalCount: number } } | null;
  type Node = RepoRefNode & {
    id: string;
    createdAt: string;
    author: { login: string } | null;
    reviews: { nodes: ReviewNode[] };
    timelineItems: { nodes: ({ createdAt: string } | null)[] };
  };
  const login = options.login;
  // The login goes into the query text as the reviews' author, so it's checked first.
  checkLogins(label, options);
  const nodes = await search<Node>(
    client,
    label,
    "is:pr",
    `reviewed-by:${login} -author:${login}`,
    options,
    `
    ... on PullRequest { id createdAt author { login } ${REPO_REF}
      reviews(first: ${REVIEWS_PER_PR}, author: "${login}") { nodes { submittedAt state comments { totalCount } } }
      ${READY_FOR_REVIEW} }`,
  );
  const result: GithubReview[] = [];
  for (const node of nodes) {
    if (node.author?.login.toLowerCase() === login.toLowerCase()) continue;
    const readyAt = readyAtOf(node);
    for (const review of node.reviews.nodes) {
      if (review === null || review.submittedAt === null || !isReviewState(review.state)) continue;
      result.push({
        ...refOf(node),
        pullRequest: node.id,
        submittedAt: review.submittedAt,
        state: review.state,
        comments: review.comments.totalCount,
        pullRequestReadyAt: readyAt,
      });
    }
  }
  return result;
}

export async function issues(client: Client, label: string, options: ReadOptions): Promise<GithubIssue[]> {
  type Node = RepoRefNode & { id: string; createdAt: string; closedAt: string | null };
  const nodes = await search<Node>(
    client,
    label,
    "is:issue",
    `author:${options.login}`,
    options,
    `
    ... on Issue { id createdAt closedAt ${REPO_REF} }`,
  );
  return nodes.map((node) => ({
    ...refOf(node),
    id: node.id,
    createdAt: node.createdAt,
    closedAt: node.closedAt ?? undefined,
  }));
}

function isReviewState(state: string): state is GithubReview["state"] {
  return state === "APPROVED" || state === "CHANGES_REQUESTED" || state === "COMMENTED" || state === "DISMISSED";
}

function refOf(node: RepoRefNode): RepoRef {
  return {
    repo: node.repository.id,
    repoPrivate: node.repository.isPrivate !== false,
    ownerDatabaseId: node.repository.owner.databaseId,
  };
}

/** The search's qualifiers, after checking every login in them. */
export function searchQuery(
  label: string,
  kind: string,
  who: string,
  options: ReadOptions,
  from: Date,
  to: Date,
): string {
  checkLogins(label, options);
  const where =
    "owner" in options.scope
      ? `${qualifier(options.scope.owner.kind)}:${options.scope.owner.login}`
      : options.scope.exceptOwners.map((owner) => `-${qualifier(owner.kind)}:${owner.login}`).join(" ");
  return `${kind} ${who} ${where} created:${stamp(from)}..${stamp(to)}`.replace(/ +/g, " ").trim();
}

/** Every login a search puts in its query, checked before any query is built. */
function checkLogins(label: string, options: ReadOptions): void {
  const owners = "owner" in options.scope ? [options.scope.owner] : options.scope.exceptOwners;
  for (const login of [options.login, ...owners.map((owner) => owner.login)]) {
    if (!GITHUB_LOGIN.test(login)) throw new SourceError(`source ${label}: a login in a search isn't a GitHub login`);
  }
}

function qualifier(kind: "User" | "Organization"): string {
  return kind === "User" ? "user" : "org";
}

function stamp(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

interface SearchPage<T> {
  search: { issueCount: number; pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: (T | null)[] };
}

/** Every result of a search over the span, split into windows of at most 1,000 results. */
async function search<T>(
  client: Client,
  label: string,
  kind: string,
  who: string,
  options: ReadOptions,
  fields: string,
): Promise<T[]> {
  const results: T[] = [];
  const seen = new Set<string>();
  const windows: [Date, Date][] = [[options.from, options.to]];
  while (windows.length > 0) {
    const [from, to] = windows.shift() as [Date, Date];
    const text = searchQuery(label, kind, who, options, from, to);
    let after: string | null = null;
    for (let page = 0; ; page++) {
      const data = await query(label, () =>
        client.graphql<SearchPage<T>>(
          `query Search($query: String!, $after: String) { search(type: ISSUE, query: $query, first: 100, after: $after) {
            issueCount pageInfo { hasNextPage endCursor } nodes { ${fields} } } }`,
          { query: text, after },
        ),
      );
      if (page === 0 && data.search.issueCount > SEARCH_LIMIT) {
        const span = to.getTime() - from.getTime();
        if (span <= SMALLEST_WINDOW_MS) {
          throw new SourceError(
            `source ${label}: more than ${SEARCH_LIMIT} results in one hour; GitHub can't list them all`,
          );
        }
        const middle = new Date(from.getTime() + Math.floor(span / 2 / 1000) * 1000);
        // Search's created:a..b includes both ends, so the second half starts a second later.
        windows.unshift([from, middle], [new Date(middle.getTime() + 1000), to]);
        break;
      }
      for (const node of data.search.nodes) {
        if (node === null) continue;
        const id = (node as { id?: string }).id;
        if (id !== undefined) {
          if (seen.has(id)) continue;
          seen.add(id);
        }
        results.push(node);
      }
      if (!data.search.pageInfo.hasNextPage) break;
      after = data.search.pageInfo.endCursor;
      if (page >= SEARCH_LIMIT / 100) throw new SourceError(`source ${label}: a search kept giving more pages`);
    }
  }
  return results;
}
