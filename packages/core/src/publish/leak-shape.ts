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
// - a group whose only active repo is private (private-groups.ts) has daily rows only when it's approved: on a run
//   that approves, or recorded by the approved settings with the same fingerprint; and the settings record only such
//   approved groups, and heldGroups names only groups the rule holds. All are worked out from the approved settings and
//   the run's key, never from the file.
import { isPublishableLanguage } from "../languages/languages.ts";
import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { anonymousLabelNumber } from "../schema/fields.ts";
import { type Collected, type CollectedRepo, hasActivity, LINE_FIELDS } from "./collected.ts";
import type { Fingerprint, PrivateGroup } from "./private-groups.ts";

export type ShapeRule =
  | "row-not-opted-in"
  | "private-count"
  | "contributions-elsewhere"
  | "anonymous-row-shows-more"
  | "first-review-times"
  | "language-not-known"
  | "visibility-not-public"
  | "id-not-public"
  | "private-group-not-approved"
  | "held-group-not-held";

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

/** What the run knows about approving groups whose only active repo is private, for the leak test's own check. */
export interface GroupApproval {
  /** The approved settings' private groups: the baseline's, never the file under test's. */
  readonly approved: readonly PrivateGroup[];
  /** Whether this run approves. */
  readonly approve: boolean;
  /** The fingerprint maker, or undefined without the key, when no such group may publish. */
  readonly fingerprint: Fingerprint | undefined;
}

/** No approvals, no key: no group whose only active repo is private may publish. */
export const NO_GROUP_APPROVAL: GroupApproval = { approved: [], approve: false, fingerprint: undefined };

export function checkShape(
  collected: Collected,
  config: ResolvedConfig,
  file: DataFile,
  path = "tallied.json",
  approval: GroupApproval = NO_GROUP_APPROVAL,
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
  const activeRepos = new Set<string>();
  for (const day of collected.days) if (!activeRepos.has(day.repo) && hasActivity(day)) activeRepos.add(day.repo);
  // A private repo's own row never has first-review times, so with them on no own row shows what its group's would.
  const shownInFull = new Set(
    config.firstReviewTimes
      ? []
      : [
          ...config.named.repos,
          ...config.private.anonymousRows.filter((row) => row.show === "everything").map((row) => row.id),
        ],
  );
  const before = new Set(approval.approved.map((g) => `${g.label}\n${g.fingerprint}`));
  // The record each group whose only active repo is private may publish under, by label: undefined while it waits.
  const allowed = new Map<string, string | undefined>();
  for (const group of config.groups) {
    const active = collected.repos.filter((r) => activeRepos.has(r.id) && r.groups.includes(group.label));
    const only = active.length === 1 ? active[0] : undefined;
    if (activeRepos.size < 2 || only?.private !== true || shownInFull.has(only.id)) continue;
    const record =
      approval.fingerprint === undefined ? undefined : `${group.label}\n${approval.fingerprint(group.label, only.id)}`;
    allowed.set(group.label, record !== undefined && (approval.approve || before.has(record)) ? record : undefined);
  }
  const waits = (label: string) => allowed.has(label) && allowed.get(label) === undefined;
  const recorded = file.settings.privateGroups.map((g) => `${g.label}\n${g.fingerprint}`);
  const allowedRecords = new Set(allowed.values());
  if (
    file.days.some((row) => row.group !== null && waits(row.group)) ||
    recorded.some((record) => !allowedRecords.has(record))
  ) {
    add("private-group-not-approved");
  }
  if ((file.heldGroups ?? []).some((label) => !waits(label))) add("held-group-not-held");
  return violations;
}
