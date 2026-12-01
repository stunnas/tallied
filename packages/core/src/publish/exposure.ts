// Decides how each collected repo may appear. Public repos and private repos the user named appear by name, private
// repos opted into an anonymous row appear as "Private project N", and every other private repo is hidden: it never
// gets a row, and it feeds published figures only as part of a block of at least MIN_HIDDEN hidden repos.
//
// A block is the hidden repos that count in exactly the same groups. Every published figure a hidden repo feeds is a
// sum over whole blocks, so subtracting one published figure from another can isolate a block but never part of one.
// A block below MIN_HIDDEN is held back from every figure, except the all-groups daily commits, active days and
// streaks, which always include all private commits.
import type { DataFileRepo } from "../schema/data-file.ts";
import type { Collected } from "./collected.ts";

/** The fewest hidden private repos any published figure that includes hidden work may come from. */
export const MIN_HIDDEN = 3;

export interface ExposureSettings {
  readonly anonymousRows: readonly string[];
  readonly namedRepos: readonly string[];
}

export interface Exposure {
  /** Repos that get their own rows, by repo ID, in the order they're listed in the data file. */
  readonly shown: ReadonlyMap<string, DataFileRepo>;
  /** Hidden repos in blocks of at least MIN_HIDDEN: they may feed group and all-groups figures. */
  readonly kept: ReadonlySet<string>;
  /** Hidden repos in smaller blocks: they feed only the all-groups daily commits. */
  readonly heldBack: ReadonlySet<string>;
}

export function planExposure(collected: Collected, settings: ExposureSettings): Exposure {
  const named = new Set(settings.namedRepos);
  const anonymousIndex = new Map(settings.anonymousRows.map((id, index) => [id, index + 1]));
  const rows: { id: string; repo: Omit<DataFileRepo, "key"> }[] = [];
  const blocks = new Map<string, string[]>();

  for (const repo of collected.repos) {
    if (!repo.private) {
      rows.push({ id: repo.id, repo: { kind: "public", name: repo.name } });
    } else if (named.has(repo.id)) {
      rows.push({ id: repo.id, repo: { kind: "named", name: repo.name } });
    } else if (anonymousIndex.has(repo.id)) {
      rows.push({ id: repo.id, repo: { kind: "anonymous", name: `Private project ${anonymousIndex.get(repo.id)}` } });
    } else {
      const signature = [...new Set(repo.groups)].sort().join("\n");
      blocks.set(signature, [...(blocks.get(signature) ?? []), repo.id]);
    }
  }

  // Keys follow a fixed order (kind, then name) so the same repos get the same keys from run to run.
  const order = { public: 0, named: 1, anonymous: 2 } as const;
  rows.sort((a, b) => order[a.repo.kind] - order[b.repo.kind] || compareText(a.repo.name, b.repo.name));
  const shown = new Map<string, DataFileRepo>();
  rows.forEach(({ id, repo }, index) => {
    shown.set(id, { key: `r${index + 1}`, ...repo } as DataFileRepo);
  });

  const kept = new Set<string>();
  const heldBack = new Set<string>();
  for (const ids of blocks.values()) {
    for (const id of ids) (ids.length >= MIN_HIDDEN ? kept : heldBack).add(id);
  }
  return { shown, kept, heldBack };
}

function compareText(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}
