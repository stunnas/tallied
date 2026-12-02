// Decides how each collected repo may appear: the one home of Tallied's rule for private work. Every repo, public or
// private, with a row or not, counts in full in every total; what's held back is names and identifiers. Public repos and
// private repos the user named appear by name, a private repo with an anonymous row appears as "Private project N"
// with the number its config entry stores, and every other private repo has no row of its own. Aggregate figures are
// published by design, so the leak test checks names, identifiers and the file's shape, never figures.
import type { AnonymousRow, AnonymousShowLevel } from "../schema/config.ts";
import type { DataFileRepo } from "../schema/data-file.ts";
import { anonymousLabel } from "../schema/fields.ts";
import type { Collected } from "./collected.ts";

export interface ExposureSettings {
  readonly anonymousRows: readonly AnonymousRow[];
  readonly namedRepos: readonly string[];
}

export interface Exposure {
  /** Repos that get their own rows, by repo ID, in the order they're listed in the data file. */
  readonly shown: ReadonlyMap<string, DataFileRepo>;
  /** What each anonymous row's own figures show, by repo ID: only repos that got an anonymous row. */
  readonly anonymousShow: ReadonlyMap<string, AnonymousShowLevel>;
}

type Row = { readonly kind: "public" | "named" | "anonymous"; readonly name: string };

export function planExposure(collected: Collected, settings: ExposureSettings): Exposure {
  const named = new Set(settings.namedRepos);
  // Only a private repo the user hasn't named gets an anonymous row. A listed ID that is public or named keeps its own
  // row and gets no anonymous one; a listed ID that wasn't collected gets none. Either way its number stays reserved,
  // so labels never move between repos.
  const anonymous = new Map(settings.anonymousRows.map((row) => [row.id, row]));
  const rows: { id: string; row: Row }[] = [];
  const anonymousShow = new Map<string, AnonymousShowLevel>();

  for (const repo of collected.repos) {
    const row = anonymous.get(repo.id);
    if (!repo.private) {
      rows.push({ id: repo.id, row: { kind: "public", name: repo.name } });
    } else if (named.has(repo.id)) {
      rows.push({ id: repo.id, row: { kind: "named", name: repo.name } });
    } else if (row !== undefined) {
      rows.push({ id: repo.id, row: { kind: "anonymous", name: anonymousLabel(row.number) } });
      anonymousShow.set(repo.id, row.show);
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
  return { shown, anonymousShow };
}

function compareText(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}
