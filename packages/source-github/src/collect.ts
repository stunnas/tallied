// Turns the config's GitHub sources into what core publishes: the repos that count, each with its groups, and one row
// per repo per day with commits and lines from git and PRs, reviews and issues from the API. The rules:
//
// - Sources: each token is read on its own (api/read-source.ts). Every token must act for the same account, the user,
//   and no two may read the same owner.
// - Repos: every repo a source's owner owns counts in the groups that list that source, forks left out (as on
//   GitHub's contribution graph). A group that counts repos you don't own (countReposYouDontOwn, and at least one
//   source) also gets the repos, outside every source owner, where the user opened a PR, reviewed or opened an issue,
//   forks left out. A group's own `repos` add theirs: by owner/name only when public (api/config-repos.ts), or by node
//   ID. A repo in no group isn't collected.
// - Lines: a repo's history is cloned and counted (git/count.ts) when the repo isn't empty and is either a source
//   owner's or one where the user has a merged PR, since only merged work is in a repo you don't own. Only the user's
//   own commits have their files read. Lines of a commit over the import threshold aren't published yet.
// - Problems in the config (a repo it names that can't be used) come back as problems, by their place in the config.
//   A failed read of GitHub or of a repo's history stops the collect, naming only the source's label.
//
// It also returns the terms the leak test needs beyond what the repos give: the sources' owners that aren't named,
// and the user's emails other than their GitHub noreply address.

import type { CollectedDay, CollectedRepo, ResolvedConfig } from "@tallied/core";
import type { ActivityLists } from "./api/activity.ts";
import { type Client, createClient } from "./api/client.ts";
import { checkNamedRepos, type NamedRepoRef } from "./api/config-repos.ts";
import { apiDays } from "./api/daily.ts";
import { SourceError } from "./api/errors.ts";
import { readElsewhere, readSource, type SourceRead } from "./api/read-source.ts";
import { type GithubRepo, reposById } from "./api/repos.ts";
import type { SourceIdentity } from "./api/source.ts";
import { countCommits, type Identity, usersCommit } from "./git/count.ts";
import type { LogCommit } from "./git/log.ts";
import { ReadRepoError, type ReadRepoInput, readRepo } from "./git/read-repo.ts";

export interface SourceToken {
  readonly label: string;
  readonly token: string;
  /** The `<secret>_OWNER` value, when set. */
  readonly ownerLogin?: string | undefined;
}

export interface CollectInput {
  readonly config: ResolvedConfig;
  /** One per source in the config, in its order. */
  readonly sources: readonly SourceToken[];
  /** TALLIED_EMAILS: the addresses the user commits with. */
  readonly emails: readonly string[];
  /** The account that owns the user's Tallied repo, which is always named. */
  readonly talliedOwner: string;
  readonly now: Date;
  /** Tests stand in for GitHub and for git. */
  readonly clientFor?: (token: string) => Client;
  readonly readHistory?: (input: ReadRepoInput) => Promise<LogCommit[]>;
}

export interface CollectTerms {
  readonly unnamedOwners: readonly { readonly login: string; readonly nodeId?: string }[];
  readonly emails: readonly string[];
}

export interface CollectResult {
  readonly repos: readonly CollectedRepo[];
  readonly days: readonly CollectedDay[];
  readonly terms: CollectTerms;
  /** Repos the config names that can't be used, by their place in the config. Any problem should stop the run. */
  readonly problems: readonly string[];
}

interface Entry {
  readonly repo: GithubRepo;
  /** The source whose token reads it. */
  readonly source: SourceToken;
  readonly groups: Set<string>;
  readonly clone: boolean;
}

export async function collect(input: CollectInput): Promise<CollectResult> {
  const { config } = input;
  const [first] = input.sources;
  if (first === undefined) throw new SourceError("no source to read");
  const clientFor = input.clientFor ?? ((token: string) => createClient({ token }));
  const clients = new Map(input.sources.map((source) => [source.label, clientFor(source.token)] as const));
  const client = (source: SourceToken) => clients.get(source.label) as Client;

  const reads: SourceRead[] = [];
  for (const source of input.sources) {
    reads.push(
      await readSource({ client: client(source), label: source.label, ownerLogin: source.ownerLogin, now: input.now }),
    );
  }
  const viewer = checkIdentities(reads);
  const owners = reads.map((read) => read.identity.owner);
  const identity: Identity = { emails: input.emails, login: viewer.login };

  const entries = new Map<string, Entry>();
  const lists: ActivityLists[] = [...reads];
  reads.forEach((read, index) => {
    const source = input.sources[index] as SourceToken;
    const groups = config.groups.filter((group) => group.sources.includes(read.label)).map((group) => group.label);
    for (const repo of read.repos) {
      if (!repo.fork) entries.set(repo.id, { repo, source, groups: new Set(groups), clone: !repo.empty });
    }
  });

  const elsewhereGroups = config.groups
    .filter((group) => group.countReposYouDontOwn && group.sources.length > 0)
    .map((group) => group.label);
  if (elsewhereGroups.length > 0) {
    const elsewhere = await readElsewhere(
      client(first),
      first.label,
      reads[0]?.identity as SourceIdentity,
      owners,
      input.now,
    );
    lists.push(elsewhere);
    const merged = new Set(elsewhere.pullRequests.filter((pr) => pr.state === "MERGED").map((pr) => pr.repo));
    for (const repo of elsewhere.repos) {
      if (repo.fork || entries.has(repo.id)) continue;
      entries.set(repo.id, {
        repo,
        source: first,
        groups: new Set(elsewhereGroups),
        clone: merged.has(repo.id) && !repo.empty,
      });
    }
  }

  const problems = await addGroupRepos(input, entries, owners, client);

  const counted = [...entries.values()].filter((entry) => entry.groups.size > 0);
  const timezone = config.timezone ?? "UTC";
  const days = new Map<string, Row>();
  const row = (date: string, repo: string): Row => {
    const key = `${date} ${repo}`;
    const existing = days.get(key);
    if (existing !== undefined) return existing;
    const created: Row = {
      date,
      repo,
      commits: 0,
      prsOpened: 0,
      prsMerged: 0,
      reviews: 0,
      issuesOpened: 0,
      linesAdded: 0,
      linesRemoved: 0,
      languages: [],
    };
    days.set(key, created);
    return created;
  };
  const ids = new Set(counted.map((entry) => entry.repo.id));
  const apiLists: ActivityLists = {
    pullRequests: lists.flatMap((list) => list.pullRequests).filter((item) => ids.has(item.repo)),
    reviews: lists.flatMap((list) => list.reviews).filter((item) => ids.has(item.repo)),
    issues: lists.flatMap((list) => list.issues).filter((item) => ids.has(item.repo)),
  };
  for (const day of apiDays(apiLists, timezone)) {
    const target = row(day.date, day.repo);
    target.prsOpened += day.prsOpened;
    target.prsMerged += day.prsMerged;
    target.reviews += day.reviews;
    target.issuesOpened += day.issuesOpened;
  }

  const readHistory = input.readHistory ?? readRepo;
  for (const entry of counted) {
    if (!entry.clone) continue;
    let commits: LogCommit[];
    try {
      commits = await readHistory({
        remote: `https://github.com/${entry.repo.name}.git`,
        token: entry.source.token,
        select: usersCommit(identity),
      });
    } catch (error) {
      if (error instanceof ReadRepoError) throw new SourceError(`source ${entry.source.label}: ${error.message}`);
      throw error;
    }
    const options = { timezone, coAuthoredLines: config.coAuthoredLines, exclude: config.exclude };
    for (const day of countCommits(commits, identity, options)) {
      const target = row(day.date, entry.repo.id);
      target.commits += day.commits;
      target.linesAdded += day.linesAdded;
      target.linesRemoved += day.linesRemoved;
      target.languages = day.languages;
    }
  }

  return {
    repos: counted.map(({ repo, groups }) => ({
      id: repo.id,
      databaseId: repo.databaseId,
      name: repo.name,
      ownerId: repo.ownerId,
      private: repo.private,
      groups: config.groups.map((group) => group.label).filter((label) => groups.has(label)),
    })),
    days: [...days.values()].sort((a, b) =>
      a.date === b.date ? (a.repo < b.repo ? -1 : a.repo > b.repo ? 1 : 0) : a.date < b.date ? -1 : 1,
    ),
    terms: leakTerms(input, owners),
    problems,
  };
}

type Row = { -readonly [K in keyof CollectedDay]: CollectedDay[K] };

/** The user every source acts for. Sources acting for different accounts, or reading the same owner, stop the read. */
function checkIdentities(reads: readonly SourceRead[]): SourceIdentity["viewer"] {
  const [first, ...rest] = reads;
  if (first === undefined) throw new SourceError("no source to read");
  for (const read of rest) {
    if (read.identity.viewer.databaseId !== first.identity.viewer.databaseId) {
      throw new SourceError(`source ${read.label}: its token acts for another account than source ${first.label}'s`);
    }
  }
  const seen = new Map<number, string>();
  for (const read of reads) {
    const other = seen.get(read.identity.owner.databaseId);
    if (other !== undefined) throw new SourceError(`sources ${other} and ${read.label} read the same owner`);
    seen.set(read.identity.owner.databaseId, read.label);
  }
  return first.identity.viewer;
}

/** Adds each group's own repos to it: names checked to be public, node IDs looked up with each source in turn. */
async function addGroupRepos(
  input: CollectInput,
  entries: Map<string, Entry>,
  owners: readonly SourceIdentity["owner"][],
  client: (source: SourceToken) => Client,
): Promise<string[]> {
  const first = input.sources[0] as SourceToken;
  const named: (NamedRepoRef & { group: string })[] = [];
  const byId: { place: string; id: string; group: string }[] = [];
  input.config.groups.forEach((group, g) => {
    group.repos.forEach((ref, r) => {
      const place = `groups[${g}].repos[${r}]`;
      if (ref.includes("/")) named.push({ place, name: ref, group: group.label });
      else byId.push({ place, id: ref, group: group.label });
    });
  });
  const checked = await checkNamedRepos(client(first), first.label, named, {
    sourceOwners: owners.map((owner) => owner.databaseId),
    namedOwners: input.config.named.owners,
    talliedOwner: input.talliedOwner,
  });
  const problems = [...checked.problems];
  const wanted = [
    ...checked.repos.map((repo) => ({
      place: repo.place,
      id: repo.id,
      group: named.find((ref) => ref.place === repo.place)?.group ?? "",
    })),
    ...byId,
  ];
  for (const want of wanted) {
    let entry = entries.get(want.id);
    for (const source of input.sources) {
      if (entry !== undefined) break;
      const [repo] = await reposById(client(source), source.label, [want.id]);
      if (repo !== undefined && !repo.fork) {
        entry = { repo, source, groups: new Set(), clone: !repo.empty };
        entries.set(repo.id, entry);
      }
    }
    if (entry === undefined) problems.push(`${want.place}: no source can see a repo with that ID, or it's a fork`);
    else entry.groups.add(want.group);
  }
  return problems;
}

function leakTerms(input: CollectInput, owners: readonly SourceIdentity["owner"][]): CollectTerms {
  const named = new Set([...input.config.named.owners, input.talliedOwner].map((login) => login.toLowerCase()));
  return {
    unnamedOwners: owners
      .filter((owner) => !named.has(owner.login.toLowerCase()))
      .map((owner) => ({ login: owner.login, nodeId: owner.id })),
    emails: input.emails.filter((email) => !/@users\.noreply\.github\.com$/i.test(email.trim())),
  };
}
