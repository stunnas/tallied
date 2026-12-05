// The weekly live check: the run's own read path (collect, then readRun's publish and leak test) against GitHub's real
// API, for one public account, with the template's config. Fixture tests replay saved answers, so they can't see
// GitHub change; this can. The workflow runs it on a schedule and by hand, never on a PR or a push, with its own token:
// read-only, and no stored secrets.
//
// That token is an App installation token, as a run's source token is (the GitHub Actions App's, installed on this
// repo), so the check reads exactly as a run does, with nothing stood in: the user is the checked account, looked up by
// login, and the source's owner is the account the installation belongs to, which owns this repo.
//
// The check reads public data only, and enforces that itself rather than trusting the token: before collecting it reads
// the repos the token's installation can read and goes on only when GitHub marks every one public, stopping on any
// other, on a refusal (a token that isn't an installation's), on no answer, on an odd answer and on more than one
// page (privateRepoAccess); and it fails on any private repo collected.
//
// A check that silently read nothing would pass, so it also proves it read: the account's activity in one repo over a
// fixed, past span must match KNOWN exactly. Those days can't change, so a mismatch means GitHub, or Tallied's reading
// of it, changed.

import { readConfig, readDataFile } from "@tallied/core";
import {
  type Client,
  type CollectInput,
  type CollectResult,
  collect,
  createClient,
  SourceError,
} from "@tallied/source-github";
import { errorKind } from "./error-kind.ts";
import { DATA_FILE_PATH } from "./paths.ts";
import { activityOf, publishingConfig, readRun } from "./read-run.ts";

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

/** The installation's own repos, the ones an App installation token can read beyond public data. */
const INSTALLATION_REPOS_PATH = "/installation/repositories?per_page=100";

/**
 * Whether the token can read a private repo: "none" when its installation lists only repos GitHub marks public, "some"
 * when it lists any other, and "unknown" when GitHub refuses the read (the token isn't an installation's), doesn't
 * answer, answers something else, or lists more repos than one page, all of which the check treats as a stop.
 */
export async function privateRepoAccess(client: Client): Promise<"none" | "some" | "unknown"> {
  let answer: { total_count?: unknown; repositories?: unknown };
  try {
    answer = await client.rest<{ total_count?: unknown; repositories?: unknown }>(INSTALLATION_REPOS_PATH);
  } catch {
    return "unknown";
  }
  const repos = answer?.repositories;
  if (!Array.isArray(repos) || answer.total_count !== repos.length) return "unknown";
  return repos.every((repo) => (repo as { private?: unknown })?.private === false) ? "none" : "some";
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
  /** The config's path, for problem messages. */
  readonly configName: string;
  /** The workflow's own token, or an App installation token whose installation can read only public repos. */
  readonly token: string;
  readonly now: Date;
  /** Tests stand in for GitHub and for collect. */
  readonly client?: Client;
  readonly collect?: (input: CollectInput) => Promise<CollectResult>;
}

export interface LiveCheckResult {
  readonly problems: readonly string[];
  /**
   * Markdown for the job summary: counts and the verdict. A failure lists the problems, which name config places,
   * sources by label, and the known public repo, never another repo.
   */
  readonly summary: string;
}

export async function liveCheck(input: LiveCheckInput): Promise<LiveCheckResult> {
  const base = input.client ?? createClient({ token: input.token });
  const parsed = readConfig(input.configText);
  // An invalid config collects nothing; readRun reports it.
  if (!parsed.ok) return finish(await runProblems(input, undefined), undefined);
  const access = await privateRepoAccess(base);
  if (access === "some") {
    return finish(["live check: the token can see private repos; use one that sees public data only"], undefined);
  }
  if (access === "unknown") {
    return finish(
      [
        "live check: GitHub didn't show that the token reads public repos only (it must be an App installation token whose installation lists at most 100 repos), so nothing was read",
      ],
      undefined,
    );
  }
  const config = publishingConfig(parsed.value, undefined, true);
  let result: CollectResult;
  try {
    result = await (input.collect ?? collect)({
      config,
      sources: config.sources.map((source) => ({ label: source.label, token: input.token })),
      emails: [],
      talliedOwner: LIVE_ACCOUNT,
      now: input.now,
      clientFor: () => base,
    });
  } catch (error) {
    if (error instanceof SourceError) return finish([error.message], undefined);
    // The error's class is set by code, never by outside data, so it can be named; its message can't.
    const kind = errorKind(error);
    return finish([`live check: collecting failed unexpectedly${kind}`], undefined);
  }
  if (result.repos.some((repo) => repo.private)) {
    return finish(["live check: a private repo was collected; the check reads public data only"], result);
  }
  const problems = await runProblems(input, result);
  return finish(problems.length > 0 ? problems : knownProblems(result), result);
}

/**
 * readRun's problems (the config's, the sources', the data file's size and the leak test's), then whether the data
 * file reads back against its schema, which checks more than publish's types do (such as hours adding up to commits).
 */
async function runProblems(input: LiveCheckInput, result: CollectResult | undefined): Promise<readonly string[]> {
  const run = await readRun({
    configText: input.configText,
    configName: input.configName,
    now: input.now,
    talliedOwner: LIVE_ACCOUNT,
    approved: undefined,
    approveWidening: true,
    ...(result === undefined
      ? {}
      : { activity: activityOf(result), terms: result.terms, sourceProblems: result.problems }),
  });
  if (!run.ok) return run.problems;
  const dataFile = run.files.find((file) => file.path === DATA_FILE_PATH);
  // A guard: readRun always produces the data file when it's ok.
  if (dataFile === undefined) return [`${DATA_FILE_PATH} wasn't produced`];
  const parsed = readDataFile(dataFile.text);
  return parsed.ok ? [] : [`${DATA_FILE_PATH} doesn't read back against its schema (${parsed.issues.length} issues)`];
}

function finish(problems: readonly string[], result: CollectResult | undefined): LiveCheckResult {
  const lines = ["## Tallied live check", ""];
  if (result !== undefined) {
    lines.push(`Read ${result.repos.length} repos and ${result.days.length} repo-days.`, "");
  }
  if (problems.length === 0) {
    lines.push("Passed: the data file passed the schema and leak checks, and the known input matched.");
  } else {
    lines.push("Failed:", "", ...problems.map((problem) => `- ${problem}`));
  }
  return { problems, summary: `${lines.join("\n")}\n` };
}
