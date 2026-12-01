// Decides how each collected repo may appear. This is the one home of the rule for hidden private repos.
//
// Public repos and private repos the user named appear by name, private repos opted into an anonymous row appear as
// "Private project N", and every other private repo is hidden: it never gets a row. Hidden repos that count in exactly
// the same groups form a block. Every figure treats the repos in a block the same way, so no combination of published
// figures can tell them apart; a block of at least MIN_HIDDEN repos is kept, so whatever a kept block contributes can't
// be traced to fewer than MIN_HIDDEN repos. A smaller block is held back from every figure, with two exceptions:
// - the all-groups daily commits, active days and streaks, which always include every private commit;
// - the private-repo count, published only when the user turns on private.showCount.
import type { AnonymousRow, AnonymousShowLevel } from "../schema/config.ts";
import type { DataFileRepo } from "../schema/data-file.ts";
import type { Collected } from "./collected.ts";

/**
 * The fewest hidden private repos a kept block must list. Dormant repos count, so a figure can be one repo's work;
 * what the rule guarantees is that nobody can tell which repo in the block it was.
 */
export const MIN_HIDDEN = 3;

export interface ExposureSettings {
  readonly anonymousRows: readonly AnonymousRow[];
  readonly namedRepos: readonly string[];
}

export interface Exposure {
  /** Repos that get their own rows, by repo ID, in the order they're listed in the data file. */
  readonly shown: ReadonlyMap<string, DataFileRepo>;
  /** Hidden repos in blocks of at least MIN_HIDDEN: they may feed group and all-groups figures. */
  readonly kept: ReadonlySet<string>;
  /** Hidden repos in smaller blocks: they feed only the all-groups daily commits. */
  readonly heldBack: ReadonlySet<string>;
  /** What each anonymous row shows, by repo ID: only repos that got an anonymous row. */
  readonly anonymousShow: ReadonlyMap<string, AnonymousShowLevel>;
}

type RowWithoutKey =
  | { readonly kind: "public" | "named"; readonly name: string }
  | { readonly kind: "anonymous"; readonly name: string };

export function planExposure(collected: Collected, settings: ExposureSettings): Exposure {
  const named = new Set(settings.namedRepos);
  const anonymousIndex = new Map(settings.anonymousRows.map((row, index) => [row.id, index + 1]));
  const rows: { id: string; row: RowWithoutKey }[] = [];
  const anonymousShow = new Map<string, AnonymousShowLevel>();
  const showOf = new Map(settings.anonymousRows.map((row) => [row.id, row.show]));
  const blocks = new Map<string, string[]>();

  for (const repo of collected.repos) {
    const anonymous = anonymousIndex.get(repo.id);
    if (!repo.private) {
      rows.push({ id: repo.id, row: { kind: "public", name: repo.name } });
    } else if (named.has(repo.id)) {
      rows.push({ id: repo.id, row: { kind: "named", name: repo.name } });
    } else if (anonymous !== undefined) {
      rows.push({ id: repo.id, row: { kind: "anonymous", name: `Private project ${anonymous}` } });
      // Only a private repo that really gets an anonymous row takes its level; a listed ID that turned out public keeps
      // all its figures, like any public repo.
      anonymousShow.set(repo.id, showOf.get(repo.id) ?? "everything");
    } else {
      const signature = blockSignature(repo.groups);
      const block = blocks.get(signature);
      if (block === undefined) blocks.set(signature, [repo.id]);
      else block.push(repo.id);
    }
  }

  // Keys follow a fixed order (kind, then name) so the same repos get the same keys from run to run.
  const order = { public: 0, named: 1, anonymous: 2 } as const;
  rows.sort((a, b) => order[a.row.kind] - order[b.row.kind] || compareText(a.row.name, b.row.name));
  const shown = new Map<string, DataFileRepo>();
  rows.forEach(({ id, row }, index) => {
    const key = `r${index + 1}`;
    shown.set(id, row.kind === "anonymous" ? { key, kind: "anonymous", name: row.name } : { key, ...row });
  });

  const kept = new Set<string>();
  const heldBack = new Set<string>();
  for (const ids of blocks.values()) {
    for (const id of ids) (ids.length >= MIN_HIDDEN ? kept : heldBack).add(id);
  }
  return { shown, kept, heldBack, anonymousShow };
}

/** The group signature that decides a hidden repo's block; the leak test uses it to find a repo's block-mates. */
export function blockSignature(groups: readonly string[]): string {
  return [...new Set(groups)].sort().join("\n");
}

function compareText(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}
