// Who a source is: the user, whose PRs, reviews and issues count, and the one owner whose repos the source reads. A
// source's token is either of two kinds, told apart by GitHub's answer to `GET /installation/repositories`, which only
// an App installation token can make:
//
// - The run App's installation token for that owner, minted for each run by the workflow. It acts for no user
//   (GraphQL's viewer is the App's bot), so the user is the account that owns the Tallied repo, looked up by login,
//   and the owner is the account the installation belongs to: an installation belongs to exactly one account, so every
//   repo that call lists has that owner. The read stops when the installation lists no repo (the App was given none)
//   or repos of more than one owner (a malformed answer).
// - A fine-grained token for one owner, refused that call (401 or 403): the user's own, or an org's, which is the org's
//   way to let a member's tool read its repos under its token policy. It acts for the user, so the account it acts
//   for (the viewer) must be the Tallied repo's owner. It covers exactly one owner, so the owners of the private repos `GET /user/repos` lists are that owner; when
//   it sees no private repo, `<secret>_OWNER` names the owner by login, trusted as given: a wrong one makes the source
//   read another account's public repos, never anything private, as long as `GET /user/repos` lists every private repo
//   the token sees (as a test with one token showed on 2026-11-27; a live test with a real fine-grained token is to
//   check it again). For a fine-grained token its one owner backs this; a broader token GitHub also refuses the
//   installation read (a classic token, say) takes this path too, and then it rests on that list alone. The read stops
//   when the token sees private repos of more than one owner, sees none and no owner is given, is given an owner that
//   isn't the one detected, or acts for an App's bot (an App token GitHub refused the installation read).
//
// A repo GitHub doesn't plainly mark public counts as private, and a repo listed without its owner's account number
// stops the read, so a malformed answer can't hide a second owner. Every stop names only the source's label. Owners are
// compared by their numeric account ID: REST and GraphQL can give the same account different node IDs (GitHub is moving
// accounts to a new ID format), but the number is stable.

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
  /** The one owner whose repos this source reads: the App installation's account, or the fine-grained token's owner. */
  readonly owner: Account & { readonly kind: "User" | "Organization" };
}

/** Most repos read from `GET /installation/repositories` or `GET /user/repos`: 100 pages of 100. */
const MAX_REPO_PAGES = 100;

interface InstallationRepos {
  readonly repositories?: readonly { readonly owner?: { readonly id?: unknown } }[];
}

interface RestRepo {
  readonly private?: unknown;
  readonly owner?: { readonly id?: unknown };
}

/**
 * Who a source is, from its token: the App path or the fine-grained token path (see the header). `ownerLogin` is the
 * `<secret>_OWNER` value, read only for a fine-grained token.
 */
export async function identifySource(
  client: Client,
  label: string,
  userLogin: string,
  ownerLogin?: string | undefined,
): Promise<SourceIdentity> {
  const first = await installationRepos(client, label, 1);
  if (first === "refused") return tokenIdentity(client, label, userLogin, ownerLogin);
  const user = await readUser(client, label, userLogin);
  const owners = await ownerIds(label, false, "the App", async (page) => {
    const answer = page === 1 ? first : await installationRepos(client, label, page);
    if (answer === "refused") throw new SourceError(`source ${label}: GitHub refused a later page of the repo list`);
    return answer.repositories;
  });
  if (owners.size > 1)
    throw new SourceError(`source ${label}: the App's installation listed repos of more than one owner`);
  const [owner] = [...owners];
  if (owner === undefined) {
    throw new SourceError(`source ${label}: the run App is installed here with no repos; give it the repos to count`);
  }
  return { user, owner: await readOwnerById(client, label, owner) };
}

/**
 * The owners' account numbers of the repos a list gives, page by page (100 to a page, at most MAX_REPO_PAGES):
 * `privateOnly` skips the repos GitHub plainly marks public. A page that isn't a list, or a repo without its owner's
 * account number, stops the read, so a malformed answer can't hide a second owner. `who` names the reader in the stop
 * for too many repos.
 */
async function ownerIds(
  label: string,
  privateOnly: boolean,
  who: string,
  pageOf: (page: number) => Promise<unknown>,
): Promise<Set<number>> {
  const owners = new Set<number>();
  for (let page = 1; page <= MAX_REPO_PAGES; page++) {
    const repos = await pageOf(page);
    if (!Array.isArray(repos)) throw new SourceError(`source ${label}: GitHub's repo list wasn't a list`);
    for (const repo of repos as RestRepo[]) {
      if (privateOnly && repo.private === false) continue;
      const ownerId = repo.owner?.id;
      if (typeof ownerId !== "number") throw new SourceError(`source ${label}: GitHub's repo list was malformed`);
      owners.add(ownerId);
    }
    if (repos.length < 100) break;
    if (page === MAX_REPO_PAGES) throw new SourceError(`source ${label}: ${who} sees more repos than a read lists`);
  }
  return owners;
}

/** One page of the installation's repos, or "refused" for a token that isn't an App installation's (401 or 403). */
async function installationRepos(client: Client, label: string, page: number): Promise<InstallationRepos | "refused"> {
  try {
    return await client.rest<InstallationRepos>(`/installation/repositories?per_page=100&page=${page}`);
  } catch (error) {
    if (error instanceof ClientError && (error.status === 401 || error.status === 403)) return "refused";
    return guarded(label, () => Promise.reject(error));
  }
}

/** The fine-grained token path (see the header): the user is the token's viewer, the owner whose private repos it sees. */
async function tokenIdentity(
  client: Client,
  label: string,
  userLogin: string,
  ownerLogin: string | undefined,
): Promise<SourceIdentity> {
  const user = await readViewer(client, label);
  // An App's token still valid but refused the installation read (a rate limit, say) acts for the App's bot; an
  // expired or revoked one fails the viewer read itself.
  if (user.login.endsWith("[bot]")) {
    throw new SourceError(`source ${label}: GitHub refused the App's token the installation read; try the run again`);
  }
  if (user.login.toLowerCase() !== userLogin.toLowerCase()) {
    throw new SourceError(`source ${label}: its token acts for another account than the Tallied repo's owner`);
  }
  const privateOwners = await ownerIds(label, true, "the token", (page) =>
    guarded(label, () => client.rest<unknown>(`/user/repos?per_page=100&page=${page}`)),
  );
  if (privateOwners.size > 1) {
    throw new SourceError(
      `source ${label}: the token sees private repos of more than one owner; use one token per owner`,
    );
  }
  const given = ownerLogin?.trim();
  const givenOwner = given === undefined || given === "" ? undefined : await readOwner(client, label, given, true);
  const [detected] = [...privateOwners];
  if (detected === undefined) {
    if (givenOwner === undefined) {
      throw new SourceError(`source ${label}: the token sees no private repo, so its owner must be given in _OWNER`);
    }
    return { user, owner: givenOwner };
  }
  if (givenOwner !== undefined && givenOwner.databaseId !== detected) {
    throw new SourceError(`source ${label}: the owner given in _OWNER isn't the owner the token reads`);
  }
  return { user, owner: givenOwner ?? (await readOwnerById(client, label, detected)) };
}

const VIEWER_QUERY = "query Viewer { viewer { login id databaseId createdAt } }";

async function readViewer(client: Client, label: string): Promise<SourceIdentity["user"]> {
  const data = await query(label, () =>
    client.graphql<{ viewer: { login: string; id: string; databaseId: number; createdAt: string } }>(VIEWER_QUERY, {}),
  );
  return data.viewer;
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

/** The owner by login: `given` when it came from `<secret>_OWNER`, otherwise from GitHub. */
async function readOwner(
  client: Client,
  label: string,
  login: string,
  given: boolean,
): Promise<SourceIdentity["owner"]> {
  if (!GITHUB_LOGIN.test(login)) {
    throw new SourceError(
      given
        ? `source ${label}: the owner given in _OWNER isn't a GitHub login`
        : `source ${label}: GitHub named an owner that isn't a GitHub login`,
    );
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
  const owner = await readOwner(client, label, account.login, false);
  if (owner.databaseId !== databaseId) throw new SourceError(`source ${label}: GitHub named a different owner`);
  return owner;
}

function ownerFrom(node: OwnerNode, label: string): SourceIdentity["owner"] {
  if (node === null || (node.__typename !== "User" && node.__typename !== "Organization")) {
    throw new SourceError(`source ${label}: the owner wasn't found`);
  }
  return { login: node.login, id: node.id, databaseId: node.databaseId, kind: node.__typename };
}
