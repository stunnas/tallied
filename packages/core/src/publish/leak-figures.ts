// The figure half of the leak test. It doesn't trust the filter: it treats publish() as a black box and checks the
// property the private-detail rules promise, that no published figure lets anyone tell which hidden repo did the work.
//
// For each hidden private repo it swaps that repo's activity with another hidden repo's and publishes again. If the
// output is unchanged for at least MIN_HIDDEN - 1 partners, the repo can't be told apart from them. A repo held back
// from everything instead may feed only the all-groups daily commits, which always include every private commit: with
// all its other activity removed and its commits changed, the output must be the same once those commit figures are
// set aside.
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import type { Collected, CollectedDay } from "./collected.ts";
import { MIN_HIDDEN } from "./exposure.ts";

export type FigureRule = "not-from-filter" | "row-not-opted-in" | "private-count" | "figure-isolates-repo";

export interface FigureViolation {
  readonly rule: FigureRule;
  readonly path: string;
}

export type Publisher = (collected: Collected, config: ResolvedConfig) => DataFile;

export function checkFigures(
  collected: Collected,
  config: ResolvedConfig,
  file: DataFile,
  publisher: Publisher,
  path = "tallied.json",
): FigureViolation[] {
  const violations: FigureViolation[] = [];
  const named = new Set(config.named.repos);
  const anonymous = new Set(config.private.anonymousRows);
  const hidden = collected.repos.filter((r) => r.private && !named.has(r.id) && !anonymous.has(r.id));

  // Rows: an anonymous row must be one the config asked for; any other row must not be an unnamed private repo.
  const unnamedPrivate = new Set(
    collected.repos.filter((r) => r.private && !named.has(r.id)).map((r) => r.name.toLowerCase()),
  );
  for (const row of file.repos) {
    const invalid =
      row.kind === "anonymous"
        ? Number(row.name.split(" ").at(-1)) > config.private.anonymousRows.length
        : unnamedPrivate.has(row.name.toLowerCase());
    if (invalid) violations.push({ rule: "row-not-opted-in", path });
  }
  if (file.privateRepos !== undefined && !config.private.showCount) violations.push({ rule: "private-count", path });

  // Figures: each hidden repo hides among at least MIN_HIDDEN - 1 others, or feeds only the all-groups commits.
  // The file must be exactly what the filter makes from this input, so the checks below are about the real file.
  const base = JSON.stringify(publisher(collected, config));
  if (JSON.stringify(file) !== base) violations.push({ rule: "not-from-filter", path });
  const same = (variant: Collected) => JSON.stringify(publisher(variant, config)) === base;
  for (const repo of hidden) {
    let partners = 0;
    for (const other of hidden) {
      if (other.id === repo.id) continue;
      if (same(swapped(collected, repo.id, other.id)) && ++partners >= MIN_HIDDEN - 1) break;
    }
    if (partners < MIN_HIDDEN - 1 && !feedsOnlyAllGroupsCommits(collected, config, publisher, repo.id)) {
      violations.push({ rule: "figure-isolates-repo", path });
    }
  }
  return violations;
}

function swapped(collected: Collected, a: string, b: string): Collected {
  const days = collected.days.map((d) => (d.repo === a ? { ...d, repo: b } : d.repo === b ? { ...d, repo: a } : d));
  return { ...collected, days };
}

/** True when the repo's activity reaches the output only through the all-groups daily commit counts. */
function feedsOnlyAllGroupsCommits(collected: Collected, config: ResolvedConfig, publisher: Publisher, id: string) {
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
  const withoutAllGroupsCommits = (file: DataFile) =>
    JSON.stringify({ ...file, days: file.days.map((r) => (r.group === null ? { ...r, commits: 0 } : r)) });
  return withoutAllGroupsCommits(publisher(changed, config)) === withoutAllGroupsCommits(publisher(collected, config));
}
