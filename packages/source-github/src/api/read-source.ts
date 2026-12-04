// One source's read from GitHub's API: who it is, the owner's repos with their releases, and the user's PRs, reviews
// and issues in those repos, plus the user's follower count. Repos no source owns are meant to be read once per run
// with readElsewhere, which leaves out every source owner's repos so nothing is read twice. collect.ts turns these reads
// into grouped repos and daily rows.

import { type ActivityLists, issues, pullRequests, type ReadOptions, reviews, type Scope } from "./activity.ts";
import type { Client } from "./client.ts";
import { query } from "./errors.ts";
import { type GithubRelease, type GithubRepo, ownedRepos, releasesBy, reposById } from "./repos.ts";
import { identifySource, type SourceIdentity } from "./source.ts";

export interface SourceRead extends ActivityLists {
  readonly label: string;
  readonly identity: SourceIdentity;
  readonly repos: readonly GithubRepo[];
  readonly releases: readonly GithubRelease[];
  /** The user's follower count when read. Public on every profile. */
  readonly followers: number;
}

export interface ElsewhereRead extends ActivityLists {
  /** The repos the user's PRs, reviews and issues outside the sources' owners were in, as far as the token sees them. */
  readonly repos: readonly GithubRepo[];
}

export interface ReadSourceInput {
  readonly client: Client;
  readonly label: string;
  /** The `<secret>_OWNER` value, when set. */
  readonly ownerLogin?: string | undefined;
  /** The end of the span read; the start is the user's account creation. */
  readonly now: Date;
}

/** The read of the user's follower count. Exported so a stand-in for it can match it exactly (the Action's live check). */
export const FOLLOWERS_QUERY = "query Followers { viewer { followers { totalCount } } }";

export async function readSource(input: ReadSourceInput): Promise<SourceRead> {
  const { client, label } = input;
  const identity = await identifySource(client, label, input.ownerLogin);
  const repos = await ownedRepos(client, label, identity.owner.login);
  const scope: Scope = { owner: { login: identity.owner.login, kind: identity.owner.kind } };
  const options = readOptions(identity, scope, input.now);
  const releases = await releasesBy(
    client,
    label,
    repos.map((repo) => repo.id),
    identity.viewer.login,
  );
  const data = await query(label, () =>
    client.graphql<{ viewer: { followers: { totalCount: number } } }>(FOLLOWERS_QUERY, {}),
  );
  return {
    label,
    identity,
    repos,
    releases,
    followers: data.viewer.followers.totalCount,
    ...(await activityIn(client, label, options)),
  };
}

/**
 * The user's activity in repos no source owns, read with one source's token: public repos, and private ones the
 * token can see. `owners` are every source's owner.
 */
export async function readElsewhere(
  client: Client,
  label: string,
  identity: SourceIdentity,
  owners: readonly SourceIdentity["owner"][],
  now: Date,
): Promise<ElsewhereRead> {
  const scope: Scope = { exceptOwners: owners.map((owner) => ({ login: owner.login, kind: owner.kind })) };
  const lists = await activityIn(client, label, readOptions(identity, scope, now));
  const ids = [...new Set([...lists.pullRequests, ...lists.reviews, ...lists.issues].map((item) => item.repo))];
  return { ...lists, repos: await reposById(client, label, ids) };
}

function readOptions(identity: SourceIdentity, scope: Scope, now: Date): ReadOptions {
  return { login: identity.viewer.login, scope, from: new Date(identity.viewer.createdAt), to: now };
}

async function activityIn(client: Client, label: string, options: ReadOptions): Promise<ActivityLists> {
  return {
    pullRequests: await pullRequests(client, label, options),
    reviews: await reviews(client, label, options),
    issues: await issues(client, label, options),
  };
}
