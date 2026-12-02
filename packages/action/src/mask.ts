// What the `read` job's live log must never show. The log is public, so every private repo's name, owner and IDs are
// registered with the runner as secrets, and the runner masks them in every later line. `read` registers them as soon
// as the run has collected, before it logs anything about the run, a failed check included. Once sources log while
// collecting, they must register each name as they learn it.
//
// It covers named and anonymous-row private repos too: their names may be published, but the log has no reason to
// show them, and masking more costs nothing.

import { type Collected, ownerOf, shortName } from "@tallied/core";

/** Every private identifier in what was collected, each once, longest first (ties in code-point order). */
export function privateTerms(collected: Collected): string[] {
  const terms = new Set<string>();
  for (const repo of collected.repos) {
    if (!repo.private) continue;
    const ids = [repo.id, repo.ownerId, repo.databaseId?.toString()];
    for (const term of [repo.name, ownerOf(repo.name), shortName(repo.name), ...ids]) {
      // Masking a one- or two-character term would hide ordinary log text without protecting anything.
      if (term !== undefined && term.length >= 3) terms.add(term);
    }
  }
  return [...terms].sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
}

/** Registers each term with the runner as an add-mask command, never through a shell. */
export function maskAll(terms: readonly string[], setSecret: (term: string) => void): void {
  for (const term of terms) setSecret(term);
}
