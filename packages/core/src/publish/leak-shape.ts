// The shape half of the leak test: what the data file holds, checked from the collected input and the config, never
// from the publisher. Figures aren't checked (exposure.ts has the rule); what's checked is which rows, fields and names
// are present:
// - no repo row names an unnamed private repo, each "Private project N" is the anonymous row the config lists under
//   that number for a collected, unnamed private repo, once, and every repoDays row belongs to a repo row;
// - an anonymous repo entry carries no stars, forks or creation day;
// - the private-repo count is present only with private.showCount, and contributions elsewhere only once approved
//   (contributionsElsewhere);
// - first-review times are present only with firstReviewTimes, and never in a private repo's own repoDays rows;
// - an anonymous row at show level "counts" has no lines fields (imported lines included), commit or PR sizes or test
//   lines in its repoDays rows, and one at "counts" or "lines" has no languages there;
// - every language name, in daily and per-repo rows, is on GitHub Linguist's list, or is Other;
// - a repo the visibility changes name as made public is a public repo with its own row, under a number no row still
//   uses;
// - a repo entry's node ID is the collected public repo's of that name: no other ID sits beside a public name;
// - a group whose only active repo is private (private-groups.ts) has daily rows only when the settings record it
//   among the approved private groups, as its row would be that repo's figures.
import { isPublishableLanguage } from "../languages/languages.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { anonymousLabelNumber } from "../schema/fields.ts";
import { type Collected, type CollectedRepo, hasActivity, LINE_FIELDS } from "./collected.ts";

export type ShapeRule =
  | "row-not-opted-in"
  | "private-count"
  | "contributions-elsewhere"
  | "anonymous-row-shows-more"
  | "first-review-times"
  | "language-not-known"
  | "visibility-not-public"
  | "id-not-public"
  | "private-group-not-approved";

export interface ShapeViolation {
  readonly rule: ShapeRule;
  readonly path: string;
}

/** Private repos the user hasn't named: anonymous-row repos and the rest. Their names must never be published. */
export function unnamedPrivateRepos(collected: Collected, config: ResolvedConfig): CollectedRepo[] {
  const named = new Set(config.named.repos);
  return collected.repos.filter((r) => r.private && !named.has(r.id));
}

/**
 * Private repos whose IDs must never be published: unnamed, with no anonymous row, and not listed anywhere in the
 * config (which is public, so an ID listed there is already out).
 */
export function unlistedPrivateRepos(collected: Collected, config: ResolvedConfig): CollectedRepo[] {
  const listed = new Set([
    ...config.private.anonymousRows.map((row) => row.id),
    ...config.groups.flatMap((g) => g.repos),
  ]);
  return unnamedPrivateRepos(collected, config).filter((r) => !listed.has(r.id));
}

export function checkShape(
  collected: Collected,
  config: ResolvedConfig,
  file: DataFile,
  path = "tallied.json",
): ShapeViolation[] {
  const violations: ShapeViolation[] = [];
  const add = (rule: ShapeRule) => violations.push({ rule, path });
  const unnamed = unnamedPrivateRepos(collected, config);
  // Only rows for unnamed private repos that were collected are anonymous rows.
  const unnamedIds = new Set(unnamed.map((r) => r.id));
  const rows = config.private.anonymousRows.filter((row) => unnamedIds.has(row.id));
  const showByNumber = new Map(rows.map((row) => [row.number, row.show]));

  const unnamedNames = new Set(unnamed.map((r) => r.name.toLowerCase()));
  const labelsSeen = new Set<number>();
  const countsOnlyKeys = new Set<string>();
  const noLanguageKeys = new Set<string>();
  let reachShown = false;
  for (const row of file.repos) {
    let valid: boolean;
    if (row.kind === "anonymous") {
      const n = anonymousLabelNumber(row.name) ?? 0;
      valid = showByNumber.has(n) && !labelsSeen.has(n);
      // An anonymous row never carries a repo's stars, forks or creation day, which could point at the project.
      if (["stars", "forks", "created"].some((field) => field in row)) reachShown = true;
      labelsSeen.add(n);
      const show = showByNumber.get(n);
      // The rule is written out here on purpose, not taken from SHOW_LEVEL_FIELDS, which the publisher uses: the leak
      // test checks the publisher's output, so it keeps its own copy.
      if (show === "counts") countsOnlyKeys.add(row.key);
      if (show === "counts" || show === "lines") noLanguageKeys.add(row.key);
    } else {
      valid = !unnamedNames.has(row.name.toLowerCase());
    }
    if (!valid) add("row-not-opted-in");
  }
  // A per-repo series under a key with no row is a row nobody opted in.
  const keys = new Set(file.repos.map((r) => r.key));
  if (file.repoDays.some((r) => !keys.has(r.repo))) add("row-not-opted-in");
  if (file.privateRepos !== undefined && !config.private.showCount) add("private-count");
  if (file.elsewhere !== undefined && !config.contributionsElsewhere) add("contributions-elsewhere");
  const showsMore = (r: DataFile["repoDays"][number]) =>
    (countsOnlyKeys.has(r.repo) &&
      (LINE_FIELDS.some((field) => field in r) || "commitSizes" in r || "prSizes" in r || "testLines" in r)) ||
    (noLanguageKeys.has(r.repo) && "languages" in r);
  if (reachShown || file.repoDays.some(showsMore)) add("anonymous-row-shows-more");
  // First-review times, a collaborator's timing: only with firstReviewTimes, and then never in a private repo's own row.
  // Which rows are public comes from the collected repos, not from the row's own kind.
  const publicNames = new Set(collected.repos.filter((r) => !r.private).map((r) => r.name.toLowerCase()));
  const publicKeys = new Set(
    file.repos.filter((r) => r.kind !== "anonymous" && publicNames.has(r.name.toLowerCase())).map((r) => r.key),
  );
  const firstReviews = (r: object) => "prFirstReviewHours" in r;
  if (
    (!config.firstReviewTimes && file.days.some(firstReviews)) ||
    file.repoDays.some((r) => firstReviews(r) && (!config.firstReviewTimes || !publicKeys.has(r.repo)))
  ) {
    add("first-review-times");
  }
  const names = [
    ...file.days.flatMap((r) => r.languages.map((l) => l.name)),
    ...file.repoDays.flatMap((r) => (r.languages ?? []).map((l) => l.name)),
  ];
  if (names.some((name) => !isPublishableLanguage(name))) add("language-not-known");
  // A repo named as made public must be public now, with its own row by that name, and its old label gone. Only a
  // collected public repo's name counts: a named private repo's, or a held-back one's, isn't among them.
  const publicRows = new Set(file.repos.filter((r) => publicNames.has(r.name.toLowerCase())).map((r) => r.name));
  if ((file.visibility?.madePublic ?? []).some((repo) => !publicRows.has(repo.name) || labelsSeen.has(repo.number))) {
    add("visibility-not-public");
  }
  const publicIds = new Map(collected.repos.filter((r) => !r.private).map((r) => [r.name.toLowerCase(), r.id]));
  if (file.repos.some((r) => "id" in r && r.id !== undefined && publicIds.get(r.name.toLowerCase()) !== r.id)) {
    add("id-not-public");
  }
  // Written out here rather than taken from private-groups.ts, which the publisher uses, as with the show levels above.
  // The fingerprint can't be checked without the run's key, so the label is.
  const approvedGroups = new Set(file.settings.privateGroups.map((g) => g.label));
  const activeRepos = new Set(collected.days.filter((day) => hasActivity(day)).map((day) => day.repo));
  const shownInFull = new Set([
    ...config.named.repos,
    ...config.private.anonymousRows.filter((row) => row.show === "everything").map((row) => row.id),
  ]);
  const heldGroup = (label: string) => {
    const active = collected.repos.filter((r) => activeRepos.has(r.id) && r.groups.includes(label));
    const only = active.length === 1 ? active[0] : undefined;
    return only?.private === true && !shownInFull.has(only.id) && !approvedGroups.has(label);
  };
  if (file.days.some((row) => row.group !== null && heldGroup(row.group))) add("private-group-not-approved");
  return violations;
}
