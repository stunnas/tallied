// The check the config schema can't make offline: a group's or a scoped card's repo given as owner/name must be
// public, and its owner, when that owner is one of the sources' owners, must be in named.owners or own the user's
// Tallied repo, since the name shows the owner. Each problem names the repo by its place in the config
// (groups[0].repos[2], cards.scoped[0].repo), never by name.
// A repo the token can't see is refused too: whether it's public can't be confirmed.

import type { Client } from "./client.ts";
import { repoByName } from "./repos.ts";

export interface NamedRepoRef {
  /** Where the repo is in the config, such as groups[0].repos[2]. */
  readonly place: string;
  readonly name: string;
}

export interface NamedRepoRules {
  /** The sources' owners, by numeric account ID. */
  readonly sourceOwners: readonly number[];
  /** named.owners, as logins, compared without case. */
  readonly namedOwners: readonly string[];
  /** The account that owns the user's Tallied repo, which is always named. */
  readonly talliedOwner: string;
}

export interface CheckedRepo {
  readonly place: string;
  /** The repo's node ID, when it passed. */
  readonly id: string;
}

/** The owner part of owner/name, as GitHub names it now (a moved repo answers under its new owner). */
function ownerLogin(name: string): string {
  return (name.split("/")[0] ?? "").toLowerCase();
}

/** The owners that may be shown by name: named.owners and the Tallied repo's owner, lowercased. */
export function shownOwnerLogins(namedOwners: readonly string[], talliedOwner: string): Set<string> {
  return new Set([...namedOwners, talliedOwner].map((login) => login.toLowerCase()));
}

export async function checkNamedRepos(
  client: Client,
  label: string,
  refs: readonly NamedRepoRef[],
  rules: NamedRepoRules,
): Promise<{ readonly repos: readonly CheckedRepo[]; readonly problems: readonly string[] }> {
  const named = shownOwnerLogins(rules.namedOwners, rules.talliedOwner);
  const sourceOwners = new Set(rules.sourceOwners);
  const repos: CheckedRepo[] = [];
  const problems: string[] = [];
  for (const ref of refs) {
    const repo = await repoByName(client, label, ref.name);
    if (repo === undefined) {
      problems.push(`${ref.place}: no public repo by that name; give a private repo by its node ID`);
    } else if (repo.private) {
      problems.push(`${ref.place}: that repo is private; give it by its node ID so its name stays out of the config`);
    } else if (sourceOwners.has(repo.ownerDatabaseId) && !named.has(ownerLogin(repo.name))) {
      problems.push(`${ref.place}: its owner is a source owner that isn't in named.owners`);
    } else {
      repos.push({ place: ref.place, id: repo.id });
    }
  }
  return { repos, problems };
}
