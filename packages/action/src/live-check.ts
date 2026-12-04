// The weekly live check: the run's own read path (collect, then readRun's publish, leak test and card check) against
// GitHub's real API, for one public account, with the template's config. Fixture tests replay saved answers, so they
// can't see GitHub change; this can. It runs on a schedule and by hand, never on a PR or a push, with the workflow's
// own token: read-only, and no stored secrets.
//
// That token acts for the workflow, not for a user, so three reads that ask "who am I" are answered for the checked
// account from its public profile instead (asAccount): the Viewer and Followers queries, and the REST list of the
// token's own repos (empty: the check sees public repos only). Everything else goes to GitHub as the run sends it.
//
// A check that silently read nothing would pass, so it also proves it read: the account's activity in one repo over a
// fixed, past span must match KNOWN exactly. Those days can't change, so a mismatch means GitHub, or Tallied's reading
// of it, changed.

import { readDataFile } from "@tallied/core";
import { type Client, type CollectInput, type CollectResult, collect, createClient } from "@tallied/source-github";

import { DATA_FILE_PATH } from "./paths.ts";
import { readRun } from "./read-run.ts";

/** The public account the check reads. It owns this repo, so its activity here is known. */
export const LIVE_ACCOUNT = "stunnas";

/** One repo's figures on one day, in the template config's time zone (UTC). */
export interface KnownDay {
  readonly date: string;
  readonly commits: number;
  readonly prsOpened: number;
  readonly prsMerged: number;
  readonly releases: number;
}

/**
 * The account's activity in stunnas/tallied over 2026-12-01 to 2026-12-03, counted apart from Tallied: commits from
 * `git log` on main (the account's own, author date in UTC, no merges), PRs from GitHub's PR list (opened and merged
 * by UTC day), and releases from its release list (published by UTC day).
 */
export const KNOWN = {
  repo: `${LIVE_ACCOUNT}/tallied`,
  days: [
    { date: "2026-12-01", commits: 3, prsOpened: 3, prsMerged: 3, releases: 0 },
    { date: "2026-12-02", commits: 4, prsOpened: 5, prsMerged: 4, releases: 0 },
    { date: "2026-12-03", commits: 17, prsOpened: 18, prsMerged: 17, releases: 2 },
  ],
} as const satisfies { repo: string; days: readonly KnownDay[] };

const FIGURES = ["commits", "prsOpened", "prsMerged", "releases"] as const;

interface PublicAccount {
  readonly login: string;
  readonly id: string;
  readonly databaseId: number;
  readonly createdAt: string;
  readonly followers: { readonly totalCount: number };
}

/**
 * A client that answers the "who am I" reads for `login` from its public profile, and sends every other read to
 * `client`. A read it doesn't recognise goes to GitHub as it is, where the workflow's token fails it, so a renamed
 * query stops the check rather than reading the wrong account.
 */
export function asAccount(client: Client, login: string): Client {
  let account: Promise<PublicAccount> | undefined;
  const profile = () => {
    account ??= client
      .graphql<{ user: PublicAccount | null }>(
        "query Account($login: String!) { user(login: $login) { login id databaseId createdAt followers { totalCount } } }",
        { login },
      )
      .then((answer) => {
        if (answer.data.user === null) throw new Error(`no public account ${login}`);
        return answer.data.user;
      });
    return account;
  };
  return {
    async graphql<T>(query: string, variables: Record<string, unknown>) {
      if (query.startsWith("query Viewer ")) {
        const { login: name, id, databaseId, createdAt } = await profile();
        return { data: { viewer: { login: name, id, databaseId, createdAt } } as T, errors: [] };
      }
      if (query.startsWith("query Followers ")) {
        const { followers } = await profile();
        return { data: { viewer: { followers } } as T, errors: [] };
      }
      return client.graphql<T>(query, variables);
    },
    async rest<T>(path: string) {
      if (path.startsWith("/user/repos?")) return [] as T;
      return client.rest<T>(path);
    },
  };
}

/** Where the collected activity differs from KNOWN, one line per figure, or nothing when it matches. */
export function knownProblems(result: Pick<CollectResult, "repos" | "days">): string[] {
  const repo = result.repos.find((candidate) => !candidate.private && candidate.name === KNOWN.repo);
  if (repo === undefined) return [`known input: ${KNOWN.repo} wasn't collected`];
  const problems: string[] = [];
  for (const known of KNOWN.days) {
    const day = result.days.find((candidate) => candidate.repo === repo.id && candidate.date === known.date);
    for (const figure of FIGURES) {
      const got = day?.[figure] ?? 0;
      if (got !== known[figure]) {
        problems.push(`known input: ${KNOWN.repo} on ${known.date}: ${figure} is ${got}, expected ${known[figure]}`);
      }
    }
  }
  return problems;
}

export interface LiveCheckInput {
  /** The template's tallied.yml, as a user's setup starts. */
  readonly configText: string;
  /** The workflow's own token. */
  readonly token: string;
  readonly now: Date;
  /** Tests stand in for GitHub and for collect. */
  readonly client?: Client;
  readonly collect?: (input: CollectInput) => Promise<CollectResult>;
}

export interface LiveCheckResult {
  readonly problems: readonly string[];
  /** Markdown for the job summary: counts and the check's verdict, never the account's repo names. */
  readonly summary: string;
}

export async function liveCheck(input: LiveCheckInput): Promise<LiveCheckResult> {
  const base = input.client ?? createClient({ token: input.token });
  const client = asAccount(base, LIVE_ACCOUNT);
  const first = readRun({
    configText: input.configText,
    configName: "template/tallied.yml",
    now: input.now,
    talliedOwner: LIVE_ACCOUNT,
    approved: undefined,
    approveWidening: true,
  });
  if (!first.ok) return finish(first.problems, undefined);
  const result = await (input.collect ?? collect)({
    config: first.config,
    sources: first.config.sources.map((source) => ({
      label: source.label,
      token: input.token,
      ownerLogin: LIVE_ACCOUNT,
    })),
    emails: [],
    talliedOwner: LIVE_ACCOUNT,
    now: input.now,
    clientFor: () => client,
  });
  const run = readRun({
    configText: input.configText,
    configName: "template/tallied.yml",
    now: input.now,
    talliedOwner: LIVE_ACCOUNT,
    approved: undefined,
    approveWidening: true,
    activity: {
      repos: result.repos,
      days: result.days,
      ...(result.followers === undefined ? {} : { followers: result.followers }),
    },
    terms: result.terms,
    sourceProblems: result.problems,
  });
  if (!run.ok) return finish(run.problems, result);
  const dataFile = run.files.find((file) => file.path === DATA_FILE_PATH);
  const parsed = dataFile === undefined ? undefined : readDataFile(dataFile.text);
  const schemaProblems =
    parsed === undefined
      ? [`${DATA_FILE_PATH} wasn't produced`]
      : parsed.ok
        ? []
        : [`${DATA_FILE_PATH} doesn't read back against its schema (${parsed.issues.length} issues)`];
  return finish([...schemaProblems, ...knownProblems(result)], result);
}

function finish(problems: readonly string[], result: CollectResult | undefined): LiveCheckResult {
  const lines = ["## Tallied live check", ""];
  if (result !== undefined) {
    const shown = result.repos.filter((repo) => !repo.private).length;
    lines.push(`Read ${result.repos.length} repos (${shown} public) and ${result.days.length} repo-days.`, "");
  }
  if (problems.length === 0) {
    lines.push("Passed: the data file passed the schema, leak and card checks, and the known input matched.");
  } else {
    lines.push("Failed:", "", ...problems.map((problem) => `- ${problem}`));
  }
  return { problems, summary: `${lines.join("\n")}\n` };
}
