// What a scoped card counts: one group, by its label, or one repo, by its data-file key, instead of all groups
// together; and how a card says which. A scoped card is listed under cards.scoped in tallied.yml (schema/config.ts),
// which names a group by its label and a repo as owner/name (public repos only) or by node ID (any public repo, and
// required for a private one, which must be in named.repos). resolveCardScope turns that into a scope the data file
// can answer, refusing anything that would name a private repo the data file doesn't already name: a repo is a card's
// subject only when it has an entry of its own as public or named, so a private repo with an anonymous row, or none,
// never gets a card.

import type { PublicOrNamedRepo } from "../metrics/reach-and-life.ts";
import type { MetricScope } from "../metrics/scope.ts";
import type { ScopedCard } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { pastYear } from "./year.ts";

/** What a scoped card counts: one group by its label, or one repo by its key in the data file. */
export type CardScope = { readonly group: string } | { readonly repo: string };

/** How a card names what it counts: a group's label, or a repo's name as the data file gives it. */
export type ScopeLabel =
  | { readonly kind: "group"; readonly label: string }
  | { readonly kind: "repo"; readonly name: string };

/** The scope's group or repo as a metric reads it, with no span; nothing for a card over all groups. */
export function scopeTarget(scope?: CardScope): MetricScope {
  if (scope === undefined) return {};
  return "group" in scope ? { group: scope.group } : { repo: scope.repo };
}

/** The past year, narrowed to the scope's group or repo when there is one. */
export function scopedYear(
  file: DataFile,
  scope?: CardScope,
): MetricScope & { readonly from: string; readonly to: string } {
  return { ...pastYear(file), ...scopeTarget(scope) };
}

/** The label a card gives its scope, or undefined for a card over all groups. */
export function scopeLabel(file: DataFile, scope: CardScope): ScopeLabel;
export function scopeLabel(file: DataFile, scope?: CardScope): ScopeLabel | undefined;
export function scopeLabel(file: DataFile, scope?: CardScope): ScopeLabel | undefined {
  if (scope === undefined) return undefined;
  if ("group" in scope) return { kind: "group", label: scope.group };
  return { kind: "repo", name: shownRepo(file, scope.repo).name };
}

/** A shown repo's entry by its key: public or named, the only kinds a card may be for; anything else throws. */
export function shownRepo(file: DataFile, key: string): PublicOrNamedRepo {
  const repo = file.repos.find((r) => r.key === key);
  if (repo === undefined || repo.kind === "anonymous") throw new Error("a scoped card's repo isn't public or named");
  return repo;
}

export type ResolvedScope =
  | { readonly ok: true; readonly scope: CardScope }
  | { readonly ok: false; readonly message: string };

/**
 * A cards.scoped entry as a scope the data file can answer. A group must be one of the file's groups. A repo given as
 * owner/name must be a public repo in the file (names compare without case, as GitHub's do); one given by node ID
 * needs `keyOfId`, from the run that collected it, since the data file holds no IDs, and must then be public or named.
 */
export function resolveCardScope(
  file: DataFile,
  entry: ScopedCard,
  keyOfId?: (id: string) => string | undefined,
): ResolvedScope {
  if ("group" in entry) {
    return file.settings.groups.some((g) => g.label === entry.group)
      ? { ok: true, scope: { group: entry.group } }
      : { ok: false, message: "names no group in the data file" };
  }
  if (entry.repo.includes("/")) {
    const name = entry.repo.toLowerCase();
    const repo = file.repos.find((r) => r.kind === "public" && r.name.toLowerCase() === name);
    return repo === undefined
      ? { ok: false, message: "names no public repo in the data file" }
      : { ok: true, scope: { repo: repo.key } };
  }
  const key = keyOfId?.(entry.repo);
  const repo = key === undefined ? undefined : file.repos.find((r) => r.key === key);
  return repo === undefined || repo.kind === "anonymous"
    ? { ok: false, message: "names no public or named repo in the data file" }
    : { ok: true, scope: { repo: repo.key } };
}
