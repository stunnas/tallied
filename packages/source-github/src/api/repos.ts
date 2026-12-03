// Repos: the ones a source owns, with what the v1 metrics read from them (stars, forks, dates, the user's releases),
// and the repos a config names, looked up so the run can check them. A repo the token can't see doesn't come back,
// whatever the reason, so a missing repo never reveals whether it exists, and a repo GitHub doesn't plainly mark
// public counts as private. A repo deleted while it's read (GitHub answers NOT_FOUND for it) is left out, though any
// releases already read from it stay; any other
// error GitHub sends with the data, and running past a list's page limit, fails the read.

import type { Client } from "./client.ts";
import { query, SourceError } from "./errors.ts";

export interface GithubRepo {
  /** The node ID. */
  readonly id: string;
  readonly databaseId: number;
  /** owner/name, as GitHub gives it now. What may be published is core's rule (CollectedRepo.name). */
  readonly name: string;
  readonly ownerId: string;
  readonly ownerDatabaseId: number;
  readonly private: boolean;
  readonly fork: boolean;
  readonly archived: boolean;
  /** No commits at all, so there's no history to read. */
  readonly empty: boolean;
  readonly stars: number;
  readonly forks: number;
  readonly createdAt: string;
  /** When anything was last pushed, or undefined for a repo never pushed to. */
  readonly pushedAt: string | undefined;
}

export interface GithubRelease {
  readonly repo: string;
  readonly publishedAt: string;
  readonly prerelease: boolean;
}

/** The most repos one owner's list is read for: 100 pages of 100. */
const MAX_REPO_PAGES = 100;
/** The most release pages read for one repo after its first: so the first page plus 100 more, of 100 each. */
const MAX_RELEASE_PAGES = 100;

const REPO_FIELDS = `id databaseId nameWithOwner isPrivate isFork isArchived isEmpty stargazerCount forkCount createdAt pushedAt
  owner { id ... on User { databaseId } ... on Organization { databaseId } }`;

interface RepoNode {
  id: string;
  databaseId: number;
  nameWithOwner: string;
  /** Anything but false counts as private. */
  isPrivate: boolean | null | undefined;
  isFork: boolean;
  isArchived: boolean;
  isEmpty: boolean;
  stargazerCount: number;
  forkCount: number;
  createdAt: string;
  pushedAt: string | null;
  owner: { id: string; databaseId: number };
}

interface Page<T> {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: (T | null)[];
}

/** Every repo the owner owns that the token can see, forks included, oldest first. */
export async function ownedRepos(client: Client, label: string, ownerLogin: string): Promise<GithubRepo[]> {
  const repos: GithubRepo[] = [];
  let after: string | null = null;
  for (let page = 0; page < MAX_REPO_PAGES; page++) {
    const data = await query(
      label,
      () =>
        client.graphql<{ repositoryOwner: { repositories: Page<RepoNode> } | null }>(
          `query OwnedRepos($login: String!, $after: String) {
          repositoryOwner(login: $login) {
            repositories(first: 100, after: $after, ownerAffiliations: [OWNER], orderBy: { field: CREATED_AT, direction: ASC }) {
              pageInfo { hasNextPage endCursor }
              nodes { ${REPO_FIELDS} }
            }
          }
        }`,
          { login: ownerLogin, after },
        ),
      ["NOT_FOUND"],
    );
    const list = data.repositoryOwner?.repositories;
    if (list === undefined) throw new SourceError(`source ${label}: the owner wasn't found`);
    for (const node of list.nodes) if (node !== null) repos.push(repoFrom(node));
    if (!list.pageInfo.hasNextPage) return repos;
    after = list.pageInfo.endCursor;
  }
  throw new SourceError(`source ${label}: the owner has more repos than a read lists`);
}

/** Looks repos up by node ID, 100 at a time. Those the token can't see are left out. */
export async function reposById(client: Client, label: string, ids: readonly string[]): Promise<GithubRepo[]> {
  const repos: GithubRepo[] = [];
  for (let start = 0; start < ids.length; start += 100) {
    const batch = ids.slice(start, start + 100);
    const data = await query(
      label,
      () =>
        client.graphql<{ nodes: ((RepoNode & { __typename: string }) | null)[] }>(
          `query ReposById($ids: [ID!]!) { nodes(ids: $ids) { __typename ... on Repository { ${REPO_FIELDS} } } }`,
          { ids: batch },
        ),
      ["NOT_FOUND"],
    );
    for (const node of data.nodes) if (node?.__typename === "Repository") repos.push(repoFrom(node));
  }
  return repos;
}

/** Looks a repo up by owner/name, or gives undefined when the token can't see it. */
export async function repoByName(client: Client, label: string, name: string): Promise<GithubRepo | undefined> {
  const [owner, repo, extra] = name.split("/");
  if (owner === undefined || repo === undefined || extra !== undefined) return undefined;
  const data = await query(
    label,
    () =>
      client.graphql<{ repository: RepoNode | null }>(
        `query RepoByName($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${REPO_FIELDS} } }`,
        { owner, name: repo },
      ),
    ["NOT_FOUND"],
  );
  return data.repository === null ? undefined : repoFrom(data.repository);
}

interface ReleaseNode {
  publishedAt: string | null;
  isDraft: boolean;
  isPrerelease: boolean;
  author: { login: string } | null;
}

/** The releases the user published in each repo, drafts left out, read 100 repos at a time. */
export async function releasesBy(
  client: Client,
  label: string,
  repoIds: readonly string[],
  login: string,
): Promise<GithubRelease[]> {
  const releases: GithubRelease[] = [];
  const keep = (repo: string, nodes: (ReleaseNode | null)[]) => {
    for (const node of nodes) {
      if (node === null || node.isDraft || node.publishedAt === null) continue;
      if (node.author?.login.toLowerCase() !== login.toLowerCase()) continue;
      releases.push({ repo, publishedAt: node.publishedAt, prerelease: node.isPrerelease });
    }
  };
  for (let start = 0; start < repoIds.length; start += 100) {
    const data = await query(
      label,
      () =>
        client.graphql<{ nodes: ({ id: string; releases: Page<ReleaseNode> } | null)[] }>(
          `query Releases($ids: [ID!]!) { nodes(ids: $ids) { ... on Repository { id
          releases(first: 100, orderBy: { field: CREATED_AT, direction: ASC }) {
            pageInfo { hasNextPage endCursor } nodes { ${RELEASE_FIELDS} } } } } }`,
          { ids: repoIds.slice(start, start + 100) },
        ),
      ["NOT_FOUND"],
    );
    for (const node of data.nodes) {
      if (node?.releases === undefined) continue;
      keep(node.id, node.releases.nodes);
      if (node.releases.pageInfo.hasNextPage && node.releases.pageInfo.endCursor !== null) {
        await moreReleases(client, label, node.id, node.releases.pageInfo.endCursor, keep);
      }
    }
  }
  return releases;
}

const RELEASE_FIELDS = "publishedAt isDraft isPrerelease author { login }";

async function moreReleases(
  client: Client,
  label: string,
  repo: string,
  cursor: string,
  keep: (repo: string, nodes: (ReleaseNode | null)[]) => void,
): Promise<void> {
  let after: string | null = cursor;
  for (let page = 0; page < MAX_RELEASE_PAGES; page++) {
    const data = await query(
      label,
      () =>
        client.graphql<{ node: { releases: Page<ReleaseNode> } | null }>(
          `query MoreReleases($id: ID!, $after: String) { node(id: $id) { ... on Repository {
          releases(first: 100, after: $after, orderBy: { field: CREATED_AT, direction: ASC }) {
            pageInfo { hasNextPage endCursor } nodes { ${RELEASE_FIELDS} } } } } }`,
          { id: repo, after },
        ),
      ["NOT_FOUND"],
    );
    // Deleted since its first page was read: what was read stays, as for any repo deleted mid-run.
    const list = data.node?.releases;
    if (list === undefined) return;
    keep(repo, list.nodes);
    after = list.pageInfo.hasNextPage ? list.pageInfo.endCursor : null;
    if (after === null) return;
  }
  throw new SourceError(`source ${label}: a repo has more releases than a read lists`);
}

function repoFrom(node: RepoNode): GithubRepo {
  return {
    id: node.id,
    databaseId: node.databaseId,
    name: node.nameWithOwner,
    ownerId: node.owner.id,
    ownerDatabaseId: node.owner.databaseId,
    private: node.isPrivate !== false,
    fork: node.isFork,
    archived: node.isArchived,
    empty: node.isEmpty,
    stars: node.stargazerCount,
    forks: node.forkCount,
    createdAt: node.createdAt,
    pushedAt: node.pushedAt ?? undefined,
  };
}
