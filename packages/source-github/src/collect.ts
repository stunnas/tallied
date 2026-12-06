// Turns the config's GitHub sources into what core publishes: the repos that count, each with its groups, and one row
// per repo per day with commits, lines and commit style from git (core's commits/commit-style.ts), and PRs, reviews,
// issues and the user's releases from the API. Each repo also carries its stars, forks and creation time (core
// publishes them only for public and named repos), and the result the user's followers. The rules:
//
// - Sources: each token is read on its own (api/read-source.ts), one per source in the config, matched by label; a
//   missing, repeated or unknown token stops the collect. Each token is the run App's installation token for one owner, or a
//   fine-grained token for one owner that acts for the user (api/source.ts); the user is the account that owns the
//   Tallied repo, and no two sources may read the same owner.
// - Repos: every repo a source's owner owns counts in the groups that list that source, forks left out (as on
//   GitHub's contribution graph). A group that counts repos you don't own (countReposYouDontOwn, and at least one
//   source) also gets the repos, outside every source owner, where the user opened a PR, reviewed or opened an issue,
//   forks left out; they're found with the first source's token, so a private repo only another source's token sees
//   isn't found. A group's own `repos` add theirs: by owner/name only when public (api/config-repos.ts), or by node
//   ID, looked up with each source's token in turn; a fork there is reported as a problem. A repo in no group isn't
//   collected.
// - Names: a public repo of a source owner that isn't in named.owners (and doesn't own the Tallied repo) is collected
//   as private, so it counts in every total but its name, which shows the owner, is never published. Its node ID, unlike
//   a private repo's, resolves to its name for anyone, so the config may not list it by node ID (in a group's `repos`,
//   `anonymousRows`, `named.repos` or a scoped card's `repo`): that is reported as a problem. A scoped card's repo given
//   as owner/name is checked as a group's is (api/config-repos.ts): a private repo, or one collected as private, is
//   reported, so its name doesn't sit in the config.
// - Lines: a repo's history is cloned and counted (git/count.ts) when the repo isn't empty and is a source owner's,
//   one a group lists in `repos`, or one where the user has a merged PR, since only merged work is in a repo you don't
//   own. Only the user's own commits have their files read: those GitHub attributes to the user on the default branch
//   (api/attributed.ts, read with the repo's source token before its clone) and those TALLIED_EMAILS or the noreply
//   address matches (git/count.ts). Lines of a commit over the import threshold are counted
//   apart, as imported lines, in no language.
// - PRs, reviews and issues: those in source owners' repos, and, whenever a group counts others' repos or lists its
//   own, those outside every source owner, read with the first source's token (so a private repo only a later source
//   sees gets its commits but not these); each counts only in a collected repo.
// - Releases: the user's published releases (drafts left out, prereleases counted) in source owners' repos only, read
//   with each source's token, on the day each was published; releases in repos no source owns aren't read.
// - Problems in the config (a repo it names that can't be used) come back as problems, by their place in the config;
//   then no history is read and no repos or rows come back, since the run stops anyway. A failed read of GitHub or of
//   a repo's history stops the collect, naming only the source's label.
//
// - Contributions elsewhere: when the config publishes them, the user's daily contributions over the past year in
//   private repos no source reads, from GitHub's contribution calendar (api/elsewhere.ts); with several sources they
//   need `publicToken` reading no private repo (checked), and otherwise aren't read.
//
// It also returns the terms the leak test needs beyond what the repos give: the sources' owners that aren't named,
// and the user's emails other than their own GitHub noreply address.

import {
  addCommitStyle,
  addPrFlowInto,
  type CollectedDay,
  type CollectedRepo,
  type CommitStyleTotals,
  DEFAULTS,
  type ElsewhereDay,
  emptyActivity,
  emptyCommitStyle,
  type LeakTerms,
  type ResolvedConfig,
} from "@tallied/core";
import type { ActivityLists } from "./api/activity.ts";
import { attributedCommits } from "./api/attributed.ts";
import { type Client, createClient } from "./api/client.ts";
import { checkNamedRepos, type NamedRepoRef, type NamedRepoRules, shownOwnerLogins } from "./api/config-repos.ts";
import { apiDays } from "./api/daily.ts";
import { elsewhereByDay, pastYearUtcDays, privateRepoAccess, restrictedByDay } from "./api/elsewhere.ts";
import { SourceError } from "./api/errors.ts";
import { readElsewhere, readSource, type SourceRead } from "./api/read-source.ts";
import { type GithubRepo, reposById } from "./api/repos.ts";
import type { SourceIdentity } from "./api/source.ts";
import { countCommits, type Identity, isOwnNoreply, usersCommit } from "./git/count.ts";
import type { LogCommit } from "./git/log.ts";
import { ReadRepoError, type ReadRepoInput, readRepo } from "./git/read-repo.ts";

export interface SourceToken {
  readonly label: string;
  readonly token: string;
  /** The `<secret>_OWNER` value, when set; read only for a fine-grained token (api/source.ts). */
  readonly ownerLogin?: string | undefined;
}

export interface CollectInput {
  readonly config: ResolvedConfig;
  /** One per source in the config, matched by label. */
  readonly sources: readonly SourceToken[];
  /**
   * TALLIED_EMAILS, optional and possibly empty: addresses GitHub doesn't link to the user's account, and co-author
   * addresses, since attribution (api/attributed.ts) covers the rest. They're also the addresses the leak test scans for.
   */
  readonly emails: readonly string[];
  /** The account that owns the user's Tallied repo, which is always named. */
  readonly talliedOwner: string;
  readonly now: Date;
  /**
   * The workflow's own token, for contributions elsewhere with more than one source (api/elsewhere.ts): used only when
   * its installation reads no private repo (the Tallied repo is public), checked; otherwise, or without it, several
   * sources' contributions elsewhere aren't read.
   */
  readonly publicToken?: string | undefined;
  /** Tests stand in for GitHub and for git. */
  readonly clientFor?: (token: string) => Client;
  readonly readHistory?: (input: ReadRepoInput) => Promise<LogCommit[]>;
}

export type CollectTerms = Pick<LeakTerms, "unnamedOwners" | "emails">;

export interface CollectResult {
  readonly repos: readonly CollectedRepo[];
  readonly days: readonly CollectedDay[];
  /** The user's followers now, from the first source's read. */
  readonly followers?: number;
  /** Contributions elsewhere over the past year, when the config publishes them and the sources could read them. */
  readonly elsewhere?: readonly ElsewhereDay[];
  readonly terms: CollectTerms;
  /** Repos the config names that can't be used, by their place in the config. Any problem should stop the run. */
  readonly problems: readonly string[];
}

/** One source with what's read through it. */
interface Source {
  readonly token: SourceToken;
  readonly client: Client;
}

interface Entry {
  readonly repo: GithubRepo;
  /** The source whose token reads it. */
  readonly source: Source;
  readonly groups: Set<string>;
  clone: boolean;
}

export async function collect(input: CollectInput): Promise<CollectResult> {
  const { config } = input;
  const sources = matchSources(input);
  const first = sources[0] as Source;
  const reads: { source: Source; read: SourceRead }[] = [];
  for (const source of sources) {
    const read = await readSource({
      client: source.client,
      label: source.token.label,
      userLogin: input.talliedOwner,
      ownerLogin: source.token.ownerLogin,
      now: input.now,
    });
    reads.push({ source, read });
  }
  const firstRead = checkIdentities(reads.map(({ read }) => read));
  const owners = reads.map(({ read }) => read.identity.owner);
  const identity: Identity = { emails: input.emails, login: firstRead.identity.user.login };
  const shownOwners = shownOwnerLogins(config.named.owners, input.talliedOwner);

  const entries = new Map<string, Entry>();
  const lists: ActivityLists[] = reads.map(({ read }) => read);
  for (const { source, read } of reads) {
    const groups = config.groups.filter((group) => group.sources.includes(read.label)).map((group) => group.label);
    for (const repo of read.repos) {
      if (!repo.fork) entries.set(repo.id, { repo, source, groups: new Set(groups), clone: !repo.empty });
    }
  }

  const elsewhereGroups = config.groups
    .filter((group) => group.countReposYouDontOwn && group.sources.length > 0)
    .map((group) => group.label);
  const listsRepos = config.groups.some((group) => group.repos.length > 0);
  if (elsewhereGroups.length > 0 || listsRepos) {
    const elsewhere = await readElsewhere(first.client, first.token.label, firstRead.identity, owners, input.now);
    lists.push(elsewhere);
    const merged = new Set(elsewhere.pullRequests.filter((pr) => pr.state === "MERGED").map((pr) => pr.repo));
    for (const repo of elsewhere.repos) {
      if (repo.fork || entries.has(repo.id)) continue;
      const clone = merged.has(repo.id) && !repo.empty;
      entries.set(repo.id, { repo, source: first, groups: new Set(elsewhereGroups), clone });
    }
  }

  const rules = {
    sourceOwners: owners.map((owner) => owner.databaseId),
    namedOwners: config.named.owners,
    talliedOwner: input.talliedOwner,
  };
  const problems = await addGroupRepos(input, sources, entries, rules);
  problems.push(...(await scopedNameProblems(input, sources, rules)));
  const unnamedOwnerIds = new Set(
    owners.filter((owner) => !shownOwners.has(owner.login.toLowerCase())).map((owner) => owner.databaseId),
  );
  problems.push(...listedPublicIdProblems(config, entries, unnamedOwnerIds));
  // A config that can't be used stops the run anyway, so no history is read for it.
  if (problems.length > 0) {
    return { repos: [], days: [], terms: leakTerms(input, owners, shownOwners, firstRead.identity.user), problems };
  }

  const counted = [...entries.values()].filter((entry) => entry.groups.size > 0);
  const timezone = config.timezone ?? DEFAULTS.timezone;
  const days = new Map<string, Row>();
  const row = (date: string, repo: string): Row => {
    const key = `${date} ${repo}`;
    let existing = days.get(key);
    if (existing === undefined) {
      existing = { date, repo, ...emptyActivity(), ...emptyCommitStyle(), languages: [], commitTimes: [] };
      days.set(key, existing);
    }
    return existing;
  };
  const ids = new Set(counted.map((entry) => entry.repo.id));
  const inCounted = <T extends { repo: string }>(items: readonly T[]) => items.filter((item) => ids.has(item.repo));
  const apiLists: ActivityLists = {
    pullRequests: inCounted(lists.flatMap((list) => list.pullRequests)),
    reviews: inCounted(lists.flatMap((list) => list.reviews)),
    issues: inCounted(lists.flatMap((list) => list.issues)),
  };
  const releases = inCounted(reads.flatMap(({ read }) => read.releases));
  for (const day of apiDays({ ...apiLists, releases }, timezone)) {
    const target = row(day.date, day.repo);
    target.prsOpened += day.prsOpened;
    target.prsMerged += day.prsMerged;
    target.reviews += day.reviews;
    target.issuesOpened += day.issuesOpened;
    addPrFlowInto(target, day);
    if ((day.releases ?? 0) > 0) target.releases = (target.releases ?? 0) + (day.releases ?? 0);
  }

  const readHistory = input.readHistory ?? readRepo;
  const options = { timezone, coAuthoredLines: config.coAuthoredLines, exclude: config.exclude };
  for (const entry of counted) {
    if (!entry.clone) continue;
    const attributed = await attributedCommits(
      entry.source.client,
      entry.source.token.label,
      entry.repo.id,
      firstRead.identity.user.id,
    );
    const repoIdentity: Identity = { ...identity, attributed };
    let commits: LogCommit[];
    try {
      commits = await readHistory({
        remote: `https://github.com/${entry.repo.name}.git`,
        token: entry.source.token.token,
        select: usersCommit(repoIdentity),
      });
    } catch (error) {
      if (error instanceof ReadRepoError) throw new SourceError(`source ${entry.source.token.label}: ${error.message}`);
      throw error;
    }
    for (const day of countCommits(commits, repoIdentity, options)) {
      const target = row(day.date, entry.repo.id);
      target.commits += day.commits;
      target.linesAdded += day.linesAdded;
      target.linesRemoved += day.linesRemoved;
      target.importedAdded += day.importedAdded;
      target.importedRemoved += day.importedRemoved;
      target.languages = day.languages;
      addCommitStyle(target, day);
      target.commitTimes = [...target.commitTimes, ...day.commitTimes];
      if (day.testLines > 0) target.testLines = (target.testLines ?? 0) + day.testLines;
    }
  }

  return {
    repos: counted.map(({ repo, groups }) => ({
      id: repo.id,
      databaseId: repo.databaseId,
      name: repo.name,
      ownerId: repo.ownerId,
      private: repo.private || unnamedOwnerIds.has(repo.ownerDatabaseId),
      groups: config.groups.map((group) => group.label).filter((label) => groups.has(label)),
      stars: repo.stars,
      forks: repo.forks,
      createdAt: repo.createdAt,
    })),
    followers: firstRead.followers,
    ...(await readElsewhereCounts(input, sources, firstRead.identity.user.login)),
    days: [...days.values()].sort((a, b) => compareText(`${a.date} ${a.repo}`, `${b.date} ${b.repo}`)),
    terms: leakTerms(input, owners, shownOwners, firstRead.identity.user),
    problems,
  };
}

/** Contributions elsewhere, when the config publishes them and the sources can be told apart (see api/elsewhere.ts). */
async function readElsewhereCounts(
  input: CollectInput,
  sources: readonly Source[],
  login: string,
): Promise<{ elsewhere?: ElsewhereDay[] }> {
  if (!input.config.contributionsElsewhere) return {};
  if (sources.length > 1 && (input.publicToken === undefined || input.publicToken === "")) return {};
  const days = pastYearUtcDays(input.now);
  const counts = [];
  for (const source of sources) counts.push(await restrictedByDay(source.client, source.token.label, login, days));
  if (sources.length === 1) return { elsewhere: elsewhereByDay(counts, undefined) };
  const clientFor = input.clientFor ?? ((token: string) => createClient({ token }));
  const publicClient = clientFor(input.publicToken ?? "");
  // Its count is only right if it reads no private repo: a private Tallied repo's token reads that repo.
  if ((await privateRepoAccess(publicClient)) !== "none") return {};
  let publicCounts: Map<string, number>;
  try {
    publicCounts = await restrictedByDay(publicClient, "", login, days);
  } catch (error) {
    if (error instanceof SourceError)
      throw new SourceError(error.message.replace(/^source : /, "the workflow token: "));
    throw error;
  }
  return { elsewhere: elsewhereByDay(counts, publicCounts) };
}

type Row = Omit<{ -readonly [K in keyof CollectedDay]: CollectedDay[K] }, keyof CommitStyleTotals> & CommitStyleTotals;

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Each of the config's sources with its token and client, in the config's order. A missing or extra token stops. */
function matchSources(input: CollectInput): Source[] {
  const labels = input.config.sources.map((source) => source.label);
  if (labels.length === 0) throw new SourceError("no source to read");
  const byLabel = new Map<string, SourceToken>();
  for (const token of input.sources) {
    if (byLabel.has(token.label)) throw new SourceError(`source ${token.label}: given twice`);
    if (!labels.includes(token.label)) throw new SourceError(`source ${token.label}: not in the config`);
    byLabel.set(token.label, token);
  }
  const clientFor = input.clientFor ?? ((token: string) => createClient({ token }));
  return labels.map((label) => {
    const token = byLabel.get(label);
    if (token === undefined) throw new SourceError(`source ${label}: no token given`);
    return { token, client: clientFor(token.token) };
  });
}

/** The first source's read. Two sources reading the same owner stop the read. */
function checkIdentities(reads: readonly SourceRead[]): SourceRead {
  const [first] = reads;
  if (first === undefined) throw new SourceError("no source to read");
  const seen = new Map<number, string>();
  for (const read of reads) {
    const other = seen.get(read.identity.owner.databaseId);
    if (other !== undefined) throw new SourceError(`sources ${other} and ${read.label} read the same owner`);
    seen.set(read.identity.owner.databaseId, read.label);
  }
  return first;
}

/** Adds each group's own repos to it: names checked to be public, node IDs looked up with each source in turn. */
async function addGroupRepos(
  input: CollectInput,
  sources: readonly Source[],
  entries: Map<string, Entry>,
  rules: NamedRepoRules,
): Promise<string[]> {
  const first = sources[0] as Source;
  const groupAt = new Map<string, string>();
  const named: NamedRepoRef[] = [];
  const byId: { place: string; id: string }[] = [];
  input.config.groups.forEach((group, g) => {
    group.repos.forEach((ref, r) => {
      const place = `groups[${g}].repos[${r}]`;
      groupAt.set(place, group.label);
      if (ref.includes("/")) named.push({ place, name: ref });
      else byId.push({ place, id: ref });
    });
  });
  const checked = await checkNamedRepos(first.client, first.token.label, named, rules);
  const problems = [...checked.problems];
  for (const want of [...checked.repos, ...byId]) {
    let entry = entries.get(want.id);
    let fork = false;
    for (const source of sources) {
      if (entry !== undefined) break;
      const [repo] = await reposById(source.client, source.token.label, [want.id]);
      if (repo === undefined) continue;
      if (repo.fork) {
        fork = true;
        break;
      }
      entry = { repo, source, groups: new Set(), clone: false };
      entries.set(repo.id, entry);
    }
    const group = groupAt.get(want.place);
    if (entry === undefined || group === undefined) {
      problems.push(`${want.place}: ${fork ? "that repo is a fork" : "no source can see a repo with that ID"}`);
      continue;
    }
    entry.groups.add(group);
    entry.clone = !entry.repo.empty;
  }
  return problems;
}

/**
 * The scoped cards' repos given as owner/name that can't be named that way: a private repo, or a public one of a
 * source owner that isn't in named.owners (collected as private). Only problems: a scoped card adds no repo.
 */
async function scopedNameProblems(
  input: CollectInput,
  sources: readonly Source[],
  rules: NamedRepoRules,
): Promise<string[]> {
  const named: NamedRepoRef[] = input.config.cards.scoped.flatMap((entry, i) =>
    "repo" in entry && entry.repo.includes("/") ? [{ place: `cards.scoped[${i}].repo`, name: entry.repo }] : [],
  );
  if (named.length === 0) return [];
  const first = sources[0] as Source;
  return [...(await checkNamedRepos(first.client, first.token.label, named, rules)).problems];
}

/** The config's node-ID entries that point at a public repo of an unnamed source owner, whose ID shows its name. */
function listedPublicIdProblems(
  config: ResolvedConfig,
  entries: ReadonlyMap<string, Entry>,
  unnamedOwnerIds: ReadonlySet<number>,
): string[] {
  const hiddenPublic = (id: string) => {
    const repo = entries.get(id)?.repo;
    return repo !== undefined && !repo.private && unnamedOwnerIds.has(repo.ownerDatabaseId);
  };
  const listed = [
    ...config.groups.flatMap((group, g) => group.repos.map((id, r) => ({ place: `groups[${g}].repos[${r}]`, id }))),
    ...config.private.anonymousRows.map((row, i) => ({ place: `private.anonymousRows[${i}]`, id: row.id })),
    ...config.named.repos.map((id, i) => ({ place: `named.repos[${i}]`, id })),
    ...config.cards.scoped.flatMap((entry, i) =>
      "repo" in entry && !entry.repo.includes("/") ? [{ place: `cards.scoped[${i}].repo`, id: entry.repo }] : [],
    ),
  ];
  return listed
    .filter(({ id }) => hiddenPublic(id))
    .map(({ place }) => `${place}: a public repo of an owner not in named.owners; its node ID would show its name`);
}

function leakTerms(
  input: CollectInput,
  owners: readonly SourceIdentity["owner"][],
  shownOwners: ReadonlySet<string>,
  user: SourceIdentity["user"],
): CollectTerms {
  return {
    unnamedOwners: owners
      .filter((owner) => !shownOwners.has(owner.login.toLowerCase()))
      .map((owner) => ({ login: owner.login, nodeId: owner.id })),
    emails: input.emails
      .map((email) => email.trim())
      .filter((email) => email !== "" && !isOwnNoreply(email, user.login)),
  };
}
