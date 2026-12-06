// Contributions elsewhere: the user's contributions in private repos, per UTC day, from GitHub's contribution calendar
// (`restrictedContributionsCount`). Counts only come back: no type, repo or owner. GitHub counts a window by whole UTC
// days (checked on 2026-12-05: half a day gave the whole day's count), so each day is asked for on its own,
// DAYS_PER_QUERY days to a query, each under its own alias. A count is 0 unless the user's profile shows private
// contributions, GitHub's own setting.
//
// What the count holds depends on who the token acts for. For a token that acts as the user it holds every private
// contribution, whatever the token can read. Checked on 2026-12-06 two ways: an OAuth token with the repo scope,
// reading all of the user's private repos, got all their private work in its count and none of those repos named; and
// a run of the earlier method with two fine-grained tokens, between them reading every private repo the user worked
// in, still published the user's whole private count as contributions elsewhere. An App installation token, which acts
// for the App's bot, got a much smaller count than the user's own token on the same calendar in a check on 2026-12-05,
// seemingly leaving out the private repos its installation reads. Either way, the count is work no source reads when
// no source reads a private repo, so collect publishes it only then; subtracting what the sources read is left for
// later.

import type { Client } from "./client.ts";
import { query, SourceError } from "./errors.ts";

/** Days asked for in one query. */
export const DAYS_PER_QUERY = 31;

/** The UTC days of the year up to `now`: 365 of them, oldest first. */
export function pastYearUtcDays(now: Date): string[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Array.from({ length: 365 }, (_, i) => new Date(today - (364 - i) * 86_400_000).toISOString().slice(0, 10));
}

/** Each day's count of the user's private contributions as GitHub gives it to this token (see above). */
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
