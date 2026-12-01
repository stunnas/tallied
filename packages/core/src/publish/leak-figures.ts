// The figure half of the leak test. It doesn't trust the filter: it treats the publisher as a black box and checks the
// promises exposure.ts and publish.ts make, from the collected input alone.
//
// Hidden repos: a hidden repo's block is decided by its groups in the input. Swapping its activity with another repo
// in the same block must leave the output unchanged for at least MIN_HIDDEN - 1 of them; otherwise the repo must be
// held back, reaching only the all-groups commit figures (with all its other activity removed and its commits changed,
// the output must be the same once those figures are set aside). Anonymous rows: changing what a row's own setting
// hides (its lines at "counts", its language names at "lines") must leave the output unchanged. A passing check costs
// about MIN_HIDDEN publishes per hidden repo and one per anonymous row that hides something.
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import type { Collected, CollectedDay, CollectedRepo } from "./collected.ts";
import { blockSignature, MIN_HIDDEN } from "./exposure.ts";

export type FigureRule =
  | "not-from-filter"
  | "row-not-opted-in"
  | "private-count"
  | "figure-isolates-repo"
  | "anonymous-row-shows-more";

export interface FigureViolation {
  readonly rule: FigureRule;
  readonly path: string;
}

export type Publisher = (collected: Collected, config: ResolvedConfig) => DataFile;

/** Private repos the user hasn't named: anonymous-row repos and hidden ones. Their names must never be published. */
export function unnamedPrivateRepos(collected: Collected, config: ResolvedConfig): CollectedRepo[] {
  const named = new Set(config.named.repos);
  return collected.repos.filter((r) => r.private && !named.has(r.id));
}

/** Private repos with no row at all: neither named nor given an anonymous row. */
export function hiddenRepos(collected: Collected, config: ResolvedConfig): CollectedRepo[] {
  const anonymous = new Set(config.private.anonymousRows.map((row) => row.id));
  return unnamedPrivateRepos(collected, config).filter((r) => !anonymous.has(r.id));
}

const ANONYMOUS_LABEL = /^Private project ([1-9][0-9]*)$/;

export function checkFigures(
  collected: Collected,
  config: ResolvedConfig,
  file: DataFile,
  publisher: Publisher,
  path = "tallied.json",
): FigureViolation[] {
  const violations: FigureViolation[] = [];
  const add = (rule: FigureRule) => violations.push({ rule, path });
  const unnamed = unnamedPrivateRepos(collected, config);
  const hidden = hiddenRepos(collected, config);

  // Rows: an anonymous row is exactly "Private project N", for a row the config asked for, once; any other row is not
  // an unnamed private repo.
  const unnamedNames = new Set(unnamed.map((r) => r.name.toLowerCase()));
  const labelsSeen = new Set<number>();
  for (const row of file.repos) {
    let valid: boolean;
    if (row.kind === "anonymous") {
      const n = Number(ANONYMOUS_LABEL.exec(row.name)?.[1] ?? Number.NaN);
      valid = n >= 1 && n <= config.private.anonymousRows.length && !labelsSeen.has(n);
      labelsSeen.add(n);
    } else {
      valid = !unnamedNames.has(row.name.toLowerCase());
    }
    if (!valid) add("row-not-opted-in");
  }
  if (file.privateRepos !== undefined && !config.private.showCount) add("private-count");

  // The file must be exactly what the filter makes from this input, so the checks below are about the real file.
  const baseFile = publisher(collected, config);
  const base = JSON.stringify(baseFile);
  if (JSON.stringify(file) !== base) add("not-from-filter");
  const same = (variant: Collected) => JSON.stringify(publisher(variant, config)) === base;

  // Partners come only from the same block, as the input decides it: a repo that merely has the same activity as one in
  // another block mustn't count.
  const blocks = new Map<string, CollectedRepo[]>();
  for (const repo of hidden) {
    const signature = blockSignature(repo.groups);
    const block = blocks.get(signature);
    if (block === undefined) blocks.set(signature, [repo]);
    else block.push(repo);
  }
  const baseWithoutAllGroupsCommits = withoutAllGroupsCommits(baseFile);
  for (const repo of hidden) {
    let partners = 0;
    for (const other of blocks.get(blockSignature(repo.groups)) ?? []) {
      if (other.id === repo.id) continue;
      if (same(swapped(collected, repo.id, other.id)) && ++partners >= MIN_HIDDEN - 1) break;
    }
    if (
      partners < MIN_HIDDEN - 1 &&
      !feedsOnlyAllGroupsCommits(collected, config, publisher, repo.id, baseWithoutAllGroupsCommits)
    ) {
      add("figure-isolates-repo");
    }
  }

  // Only rows for unnamed private repos are anonymous rows; an ID listed there for a public or named repo isn't one.
  const unnamedIds = new Set(unnamed.map((r) => r.id));
  for (const row of config.private.anonymousRows) {
    if (row.show === "everything" || !unnamedIds.has(row.id)) continue;
    const changed = (d: CollectedDay): CollectedDay =>
      row.show === "counts"
        ? { ...d, linesAdded: d.linesAdded + 7, linesRemoved: d.linesRemoved + 7, languages: [] }
        : { ...d, languages: d.languages.map((l) => ({ ...l, name: `${l.name} renamed` })) };
    const variant = { ...collected, days: collected.days.map((d) => (d.repo === row.id ? changed(d) : d)) };
    if (!same(variant)) add("anonymous-row-shows-more");
  }
  return violations;
}

function swapped(collected: Collected, a: string, b: string): Collected {
  const days = collected.days.map((d) => (d.repo === a ? { ...d, repo: b } : d.repo === b ? { ...d, repo: a } : d));
  return { ...collected, days };
}

/** True when the repo's activity reaches the output only through the all-groups daily commit counts. */
function feedsOnlyAllGroupsCommits(
  collected: Collected,
  config: ResolvedConfig,
  publisher: Publisher,
  id: string,
  baseWithoutAllGroupsCommits: string,
): boolean {
  const changed: Collected = {
    ...collected,
    days: collected.days.map(
      (d): CollectedDay =>
        d.repo === id
          ? {
              ...d,
              commits: d.commits > 0 ? d.commits + 1 : 0,
              prsOpened: 0,
              prsMerged: 0,
              reviews: 0,
              issuesOpened: 0,
              linesAdded: 0,
              linesRemoved: 0,
              languages: [],
            }
          : d,
    ),
  };
  return withoutAllGroupsCommits(publisher(changed, config)) === baseWithoutAllGroupsCommits;
}

/** The file as JSON with the all-groups daily commits set aside, the one figure every private commit may reach. */
function withoutAllGroupsCommits(file: DataFile): string {
  return JSON.stringify({ ...file, days: file.days.map((r) => (r.group === null ? { ...r, commits: 0 } : r)) });
}
