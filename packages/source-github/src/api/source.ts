// Who a source is: the user, whose PRs, reviews and issues count, and the one owner whose repos the source reads. A
// source's token is the run App's installation token for that owner, minted for each run by the workflow. It acts for no
// user (GraphQL's viewer is the App's bot), so the user is the account that owns the Tallied repo, looked up by login.
// The owner is the account the App's installation belongs to: an installation belongs to exactly one account, so every
// repo `GET /installation/repositories` lists has that owner. Only an App installation token can make that call, so a
// token of any other kind (a personal access token, say) stops the read. A read also stops, naming only the source's label,
// when the installation lists no repo (the App was given none) or repos of more than one owner (a malformed answer).
//
// A repo listed without its owner's account number stops the read, so a malformed answer can't hide a second owner.
// Owners are compared by their numeric account ID: REST and GraphQL can give the same account different node IDs
// (GitHub is moving accounts to a new ID format), but the number is stable.

import { GITHUB_LOGIN } from "@tallied/core";
import type { Client } from "./client.ts";
import { ClientError } from "./client.ts";
import { guarded, query, SourceError } from "./errors.ts";

export interface Account {
  readonly login: string;
  /** The GraphQL node ID. */
  readonly id: string;
  readonly databaseId: number;
}

export interface SourceIdentity {
  /** The user: the account that owns the Tallied repo, whose work counts. */
  readonly user: Account & { readonly createdAt: string };
  /** The one owner whose repos this source reads: the account the run App's installation belongs to. */
  readonly owner: Account & { readonly kind: "User" | "Organization" };
}

/** Most repos read from `GET /installation/repositories`: 100 pages of 100. */
const MAX_REPO_PAGES = 100;

interface InstallationRepos {
  readonly repositories?: readonly { readonly owner?: { readonly id?: unknown } }[];
}

export async function identifySource(client: Client, label: string, userLogin: string): Promise<SourceIdentity> {
  const user = await readUser(client, label, userLogin);
  const owners = new Set<number>();
  for (let page = 1; page <= MAX_REPO_PAGES; page++) {
    const answer = await installationRepos(client, label, page);
    const repos = answer.repositories;
    if (!Array.isArray(repos)) throw new SourceError(`source ${label}: GitHub's repo list wasn't a list`);
    for (const repo of repos) {
      const ownerId = repo.owner?.id;
      if (typeof ownerId !== "number") throw new SourceError(`source ${label}: GitHub's repo list was malformed`);
      owners.add(ownerId);
    }
    if (repos.length < 100) break;
    if (page === MAX_REPO_PAGES) throw new SourceError(`source ${label}: the App sees more repos than a read lists`);
  }
  if (owners.size > 1)
    throw new SourceError(`source ${label}: the App's installation listed repos of more than one owner`);
  const [owner] = [...owners];
  if (owner === undefined) {
    throw new SourceError(`source ${label}: the run App is installed here with no repos; give it the repos to count`);
  }
  return { user, owner: await readOwnerById(client, label, owner) };
}

/** One page of the installation's repos; a token that isn't an App installation's is refused here. */
async function installationRepos(client: Client, label: string, page: number): Promise<InstallationRepos> {
  try {
    return await client.rest<InstallationRepos>(`/installation/repositories?per_page=100&page=${page}`);
  } catch (error) {
    if (error instanceof ClientError && (error.status === 401 || error.status === 403)) {
      throw new SourceError(
        `source ${label}: its token isn't an App installation token (GitHub answered ${error.status})`,
      );
    }
    return guarded(label, () => Promise.reject(error));
  }
}

/** The read of the user, by login. Exported so the live check's tests can match it exactly. */
export const USER_QUERY = "query User($login: String!) { user(login: $login) { login id databaseId createdAt } }";

async function readUser(client: Client, label: string, login: string): Promise<SourceIdentity["user"]> {
  if (!GITHUB_LOGIN.test(login))
    throw new SourceError(`source ${label}: the Tallied repo's owner isn't a GitHub login`);
  const data = await query(
    label,
    () =>
      client.graphql<{ user: { login: string; id: string; databaseId: number; createdAt: string } | null }>(
        USER_QUERY,
        { login },
      ),
    ["NOT_FOUND"],
  );
  if (data.user === null) throw new SourceError(`source ${label}: the Tallied repo's owner isn't a GitHub user`);
  return data.user;
}

const OWNER_FIELDS = "__typename login id ... on User { databaseId } ... on Organization { databaseId }";

type OwnerNode = { __typename: string; login: string; id: string; databaseId: number } | null;

async function readOwner(client: Client, label: string, login: string): Promise<SourceIdentity["owner"]> {
  if (!GITHUB_LOGIN.test(login)) {
    throw new SourceError(`source ${label}: GitHub named an owner that isn't a GitHub login`);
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
