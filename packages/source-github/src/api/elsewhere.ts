// Contributions elsewhere: the user's contributions in private repos a token can't read, per UTC day, from GitHub's
// contribution calendar (`restrictedContributionsCount`). Counts only come back: no type, repo or owner. GitHub counts
// a window by whole UTC days (checked on 2026-12-05: half a day gave the whole day's count), so each day is asked for on
// its own, DAYS_PER_QUERY days to a query, each under its own alias. A count is 0 unless the user's profile shows
// private contributions, GitHub's own setting.
//
// A token's count covers every private repo it can't read, so with several sources each one's count holds the other
// sources' private work too. Sources never share an owner, so the work no source reads is the sum of the sources'
// counts less the count of a token that reads no private repo once for each source beyond the first: elsewhereByDay
// does that sum, never below 0. The workflow's own token reads no private repo when the Tallied repo is public, which
// privateRepoAccess checks before its count is used; otherwise, with several sources, the counts aren't read.
//
// Each source's count also holds the work in its owner's private repos its token leaves out (an App install's or
// fine-grained token's repo selection), so those count here too, unnamed, with any number of sources.

import type { Client } from "./client.ts";
import { query, SourceError } from "./errors.ts";

/** The installation's own repos, the ones an App installation token can read beyond public data. */
const INSTALLATION_REPOS_PATH = "/installation/repositories?per_page=100";

/**
 * Whether the token can read a private repo: "none" when its installation lists only repos GitHub marks public, "some"
 * when it lists any other, and "unknown" when GitHub refuses the read (the token isn't an installation's), doesn't
 * answer, answers something else, or lists more repos than one page: anything but "none" isn't proven public, so the
 * live check stops and collect skips several sources' contributions elsewhere.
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

/** Each day's count of the user's contributions in private repos the token can't read. */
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

/**
 * The work no source reads, per day: one source's own count, or, with several, their sum less `publicCounts` (a token
 * that reads no private repo) once for each source beyond the first. Days with none are left out.
 */
export function elsewhereByDay(
  sourceCounts: readonly ReadonlyMap<string, number>[],
  publicCounts: ReadonlyMap<string, number> | undefined,
): { date: string; contributions: number }[] {
  const [first, ...rest] = sourceCounts;
  if (first === undefined) return [];
  const days: { date: string; contributions: number }[] = [];
  for (const [date, count] of first) {
    let total = count;
    for (const other of rest) total += (other.get(date) ?? 0) - (publicCounts?.get(date) ?? 0);
    if (total > 0) days.push({ date, contributions: total });
  }
  return days;
}
