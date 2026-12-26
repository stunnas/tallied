// What the `read` job's live log must never show. The log is public, so every secret value and private name the run
// learns is registered with the runner as a secret, and the runner masks it in every later line: the source tokens,
// `<secret>_OWNER` logins and TALLIED_EMAILS addresses as soon as they're read (and TALLIED_FINGERPRINT_KEY, which
// main.ts masks as the read command starts), then each private repo's name, owner
// and IDs and each unnamed source owner's login and ID as soon as the sources return (main.ts, collectSources), all
// before the run logs anything else, a failed check included. Terms under MIN_MASKED_LENGTH characters aren't masked.
// Sources don't log while collecting; if one ever does, it must register each name as it learns it.
//
// It covers named and anonymous-row private repos too: their names may be published, but the log has no reason to
// show them, and masking more costs nothing.

import { type Collected, ownerOf, shortName } from "@tallied/core";

/** Masking a one- or two-character term would hide ordinary log text without protecting anything. */
const MIN_MASKED_LENGTH = 3;

/** Every private identifier in what was collected, each once, longest first (ties in code-point order). */
export function privateTerms(collected: Pick<Collected, "repos">): string[] {
  const terms = new Set<string>();
  for (const repo of collected.repos) {
    if (!repo.private) continue;
    const ids = [repo.id, repo.ownerId, repo.databaseId?.toString()];
    for (const term of [repo.name, ownerOf(repo.name), shortName(repo.name), ...ids]) {
      if (term !== undefined && term.length >= MIN_MASKED_LENGTH) terms.add(term);
    }
  }
  return [...terms].sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
}

/** Registers each term of MIN_MASKED_LENGTH or more, once, with the runner as an add-mask command, never through a shell. */
export function maskAll(terms: readonly string[], setSecret: (term: string) => void): void {
  for (const term of new Set(terms)) if (term.length >= MIN_MASKED_LENGTH) setSecret(term);
}
