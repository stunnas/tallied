// Who a source is: the account its token acts for (the viewer, whose PRs, reviews and issues count) and the one owner
// whose repos it reads. The config never names the owner, so it's learned from the token, as the config's design
// requires: a fine-grained token covers exactly one owner, so the owners of the private repos `GET /user/repos` lists
// are that owner. When the token sees no private repo, the optional `<secret>_OWNER` secret names the owner by login.
// A read stops, naming only the source's label, when the token sees private repos of more than one owner, when it sees
// none and no owner is given, or when the given owner isn't the one detected. When the token sees no private repo,
// the given owner can't be checked against anything, so it's trusted as given: a wrong one makes this source read
// another account's public repos, never anything private, as long as `GET /user/repos` lists every private repo the
// token sees (as a test with one token showed on 2026-11-27; a live test with a real fine-grained token is to check it again).
//
// A repo GitHub doesn't plainly mark public counts as private, and a private repo listed without its owner's account
// number stops the read, so a malformed answer can't hide a second owner.
// Owners are compared by their numeric account ID: REST and GraphQL can give the same account different node IDs
// (GitHub is moving accounts to a new ID format), but the number is stable.

import { GITHUB_LOGIN } from "@tallied/core";
import type { Client } from "./client.ts";
import { guarded, query, SourceError } from "./errors.ts";

export interface Account {
  readonly login: string;
  /** The GraphQL node ID. */
  readonly id: string;
  readonly databaseId: number;
}

export interface SourceIdentity {
  /** The account the token acts for: the user, also for an org-owned token. */
  readonly viewer: Account & { readonly createdAt: string };
  /** The one owner whose repos this source reads. */
  readonly owner: Account & { readonly kind: "User" | "Organization" };
}

/** Most repos read from `GET /user/repos`: 100 pages of 100. */
const MAX_REPO_PAGES = 100;

interface RestRepo {
  readonly private?: unknown;
  readonly owner?: { readonly id?: unknown };
}

export async function identifySource(
  client: Client,
  label: string,
  ownerLogin: string | undefined,
): Promise<SourceIdentity> {
  const viewer = await readViewer(client, label);
  const privateOwners = new Set<number>();
  for (let page = 1; page <= MAX_REPO_PAGES; page++) {
    const repos = await guarded(label, () => client.rest<RestRepo[]>(`/user/repos?per_page=100&page=${page}`));
    if (!Array.isArray(repos)) throw new SourceError(`source ${label}: GitHub's repo list wasn't a list`);
    for (const repo of repos) {
      if (repo.private === false) continue;
      const ownerId = repo.owner?.id;
      if (typeof ownerId !== "number") throw new SourceError(`source ${label}: GitHub's repo list was malformed`);
      privateOwners.add(ownerId);
    }
    if (repos.length < 100) break;
    if (page === MAX_REPO_PAGES) throw new SourceError(`source ${label}: the token sees more repos than a read lists`);
  }
  if (privateOwners.size > 1) {
    throw new SourceError(
      `source ${label}: the token sees private repos of more than one owner; use one token per owner`,
    );
  }
  const given = ownerLogin?.trim();
  const givenOwner = given === undefined || given === "" ? undefined : await readOwner(client, label, given);
  const [detected] = [...privateOwners];
  if (detected === undefined) {
    if (givenOwner === undefined) {
      throw new SourceError(`source ${label}: the token sees no private repo, so its owner must be given in _OWNER`);
    }
    return { viewer, owner: givenOwner };
  }
  if (givenOwner !== undefined && givenOwner.databaseId !== detected) {
    throw new SourceError(`source ${label}: the owner given in _OWNER isn't the owner the token reads`);
  }
  return { viewer, owner: givenOwner ?? (await readOwnerById(client, label, detected)) };
}

/** The read of who a token acts for. Exported so a stand-in for it can match it exactly (the Action's live check). */
export const VIEWER_QUERY = "query Viewer { viewer { login id databaseId createdAt } }";

async function readViewer(client: Client, label: string): Promise<SourceIdentity["viewer"]> {
  const data = await query(label, () =>
    client.graphql<{ viewer: { login: string; id: string; databaseId: number; createdAt: string } }>(VIEWER_QUERY, {}),
  );
  return data.viewer;
}

const OWNER_FIELDS = "__typename login id ... on User { databaseId } ... on Organization { databaseId }";

type OwnerNode = { __typename: string; login: string; id: string; databaseId: number } | null;

async function readOwner(client: Client, label: string, login: string): Promise<SourceIdentity["owner"]> {
  if (!GITHUB_LOGIN.test(login)) {
    throw new SourceError(`source ${label}: the owner given in _OWNER isn't a GitHub login`);
  }
  const data = await query(
    label,
    () =>
      client.graphql<{ repositoryOwner: OwnerNode }>(
        `query Owner($login: String!) { repositoryOwner(login: $login) { ${OWNER_FIELDS} } }`,
        { login },
      ),
    ["NOT_FOUND"],
  );
  return ownerFrom(data.repositoryOwner, label);
}

async function readOwnerById(client: Client, label: string, databaseId: number): Promise<SourceIdentity["owner"]> {
  const account = await guarded(label, () => client.rest<{ login?: unknown }>(`/user/${databaseId}`));
  if (typeof account.login !== "string") throw new SourceError(`source ${label}: GitHub didn't name the token's owner`);
  const owner = await readOwner(client, label, account.login);
  if (owner.databaseId !== databaseId) throw new SourceError(`source ${label}: GitHub named a different owner`);
  return owner;
}

function ownerFrom(node: OwnerNode, label: string): SourceIdentity["owner"] {
  if (node === null || (node.__typename !== "User" && node.__typename !== "Organization")) {
    throw new SourceError(`source ${label}: the owner wasn't found`);
  }
  return { login: node.login, id: node.id, databaseId: node.databaseId, kind: node.__typename };
}
