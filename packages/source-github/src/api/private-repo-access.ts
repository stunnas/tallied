// Whether a token can read a private repo, for the live check, which reads with its own token and must read public
// data only (packages/action/src/live-check.ts).

import type { Client } from "./client.ts";

/** The installation's own repos, the ones an App installation token can read beyond public data. */
const INSTALLATION_REPOS_PATH = "/installation/repositories?per_page=100";

/**
 * Whether the token can read a private repo: "none" when its installation lists only repos GitHub marks public, "some"
 * when it lists any other, and "unknown" when GitHub refuses the read (the token isn't an installation's), doesn't
 * answer, answers something else, or lists more repos than one page: anything but "none" isn't proven public, so the
 * live check stops.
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
