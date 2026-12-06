// Contributions elsewhere: the user's contributions in private repos, per UTC day, from GitHub's contribution calendar
// (`restrictedContributionsCount`). Counts only come back: no type, repo or owner. GitHub counts a window by whole UTC
// days (checked on 2026-12-05: half a day gave the whole day's count), so each day is asked for on its own,
// DAYS_PER_QUERY days to a query, each under its own alias. A count is 0 unless the user's profile shows private
// contributions, GitHub's own setting.
//
// The count holds every private contribution, whatever the token can read: checked on 2026-12-06 with a token that
// reads all of the user's private repos, whose count still held all their private work and named none of those repos.
// So it is work no source reads only when no source reads a private repo, and collect publishes it only then.
//
// privateRepoAccess, below, is the live check's: it proves its token reads public data only.

import type { Client } from "./client.ts";
import { query, SourceError } from "./errors.ts";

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

/** Days asked for in one query. */
export const DAYS_PER_QUERY = 31;

/** The UTC days of the year up to `now`: 365 of them, oldest first. */
export function pastYearUtcDays(now: Date): string[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: 365 }, (_, i) => new Date(today - (364 - i) * 86_400_000).toISOString().slice(0, 10));
}

/** Each day's count of the user's contributions in private repos, whatever the token can read. */
export async function restrictedByDay(
  client: Client,
  label: string,
  login: string,
  days: readonly string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  for (let start = 0; start < days.length; start += DAYS_PER_QUERY) {
    const batch = days.slice(start, start + DAYS_PER_QUERY);
    const variables: Record<string, string> = { login };
    const params = ["$login: String!"];
    const fields = batch.map((day, i) => {
      variables[`f${i}`] = `${day}T00:00:00Z`;
      variables[`t${i}`] = `${day}T23:59:59Z`;
      params.push(`$f${i}: DateTime!`, `$t${i}: DateTime!`);
      return `d${i}: contributionsCollection(from: $f${i}, to: $t${i}) { restrictedContributionsCount }`;
    });
    const data = await query(label, () =>
      client.graphql<{ user: Record<string, { restrictedContributionsCount: number }> | null }>(
        `query Elsewhere(${params.join(", ")}) { user(login: $login) { ${fields.join(" ")} } }`,
        variables,
      ),
    );
    // A missing user or day means GitHub's answer changed: stop rather than publish an empty figure.
    if (data.user === null) throw new SourceError(`source ${label}: GitHub found no user for the contribution counts`);
    batch.forEach((day, i) => {
      const count = data.user?.[`d${i}`]?.restrictedContributionsCount;
      if (typeof count !== "number")
        throw new SourceError(`source ${label}: GitHub's contribution counts were malformed`);
      counts.set(day, Number.isInteger(count) && count > 0 ? count : 0);
    });
  }
  return counts;
}
