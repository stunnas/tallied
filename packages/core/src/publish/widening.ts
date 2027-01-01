// The widening gate's rule. A widening change, one of the changes listed below, would let the output show more than the
// approved settings, and is published only on a run the owner of the Tallied repo approves (the Action's approval.ts
// says which runs can). Until then a run publishes with the config narrowed to what was approved.
//
// The approved settings are the `settings` of the data file the run last deployed to Pages: its baseline. The baseline
// is untrusted input, so it can only narrow: narrowing takes what the config and the baseline both allow, and nothing
// the baseline lists is ever added. With no baseline (a first setup), nothing counts as approved: no source is
// collected, no repo is named, no anonymous row is shown, the count and first-review times stay off and the Split
// card isn't published. A baseline that exists but can't be
// read stops any run without approval instead (packages/action/src/baseline.ts), so a passing failure never resets what
// was approved.
//
// The widening changes: a new source (or an approved source's label given another kind or secret), a new named repo or
// owner, a new anonymous row, a row's `show` level raised, `showCount` or `firstReviewTimes` turned on, the Split
// card's first publish, and contributions elsewhere turned on (neither has a setting, so each waits until a baseline
// records `splitCard` or `contributionsElsewhere`), and a group whose only active repo is private, which activity
// decides, so private-groups.ts checks it once the run has collected. Everything else isn't gated, though some of it can show more:
// docs/approving-changes.md lists what, and docs/private-work.md the names the leak test still stops. A release that publishes
// more with no setting to approve it by must change `schemaVersion`, so the old baseline doesn't read and the next run
// needs the owner's approval: one that makes a show level publish more (as schema version 0.5.0 did, adding languages
// at `everything`), or a new field no setting gates (as 0.10.0 did, adding which repos changed visibility). Its minor
// version before 1.0, its major version from 1.0 (version.ts reads an older minor then).

import type { AnonymousShowLevel, ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { ANONYMOUS_SHOW_LEVELS } from "../schema/fields.ts";

export type ApprovedSettings = DataFile["settings"];

/**
 * One change that would show more. `path` is where it is in tallied.yml, such as `/named/repos/1` (the Split card,
 * which has no setting, by `/cards`): the run summary
 * names changes by place, never by an ID or login, so it can't name anything before it's approved.
 */
export type WideningChange =
  | {
      readonly kind:
        | "source"
        | "named-repo"
        | "named-owner"
        | "show-count"
        | "first-review-times"
        | "split-card"
        | "contributions-elsewhere"
        | "private-group";
      readonly path: string;
    }
  | { readonly kind: "anonymous-row"; readonly path: string; readonly show: AnonymousShowLevel }
  | {
      readonly kind: "anonymous-show";
      readonly path: string;
      readonly from: AnonymousShowLevel;
      readonly to: AnonymousShowLevel;
    };

/** The widening changes (the header lists them) between the config and the approved settings, in config order. */
export function wideningChanges(config: ResolvedConfig, approved: ApprovedSettings | undefined): WideningChange[] {
  const ok = approvedLookup(approved);
  const changes: WideningChange[] = [];
  config.sources.forEach((source, i) => {
    if (!ok.source(source)) changes.push({ kind: "source", path: `/sources/${i}` });
  });
  config.named.repos.forEach((id, i) => {
    if (!ok.repos.has(id)) changes.push({ kind: "named-repo", path: `/named/repos/${i}` });
  });
  config.named.owners.forEach((login, i) => {
    if (!ok.owner(login)) changes.push({ kind: "named-owner", path: `/named/owners/${i}` });
  });
  config.private.anonymousRows.forEach((row, i) => {
    const path = `/private/anonymousRows/${i}`;
    const was = ok.rows.get(row.id);
    if (was === undefined) changes.push({ kind: "anonymous-row", path, show: row.show });
    else if (rank(row.show) > rank(was)) changes.push({ kind: "anonymous-show", path, from: was, to: row.show });
  });
  if (config.private.showCount && !ok.showCount) changes.push({ kind: "show-count", path: "/private/showCount" });
  if (config.firstReviewTimes && !ok.firstReviewTimes) {
    changes.push({ kind: "first-review-times", path: "/firstReviewTimes" });
  }
  // The Split card has no place in tallied.yml, so its change is named by the cards section it belongs to.
  if (config.splitCard && !ok.splitCard) changes.push({ kind: "split-card", path: "/cards" });
  // Contributions elsewhere have no place in tallied.yml either; they come from the sources, so are named by that section.
  if (config.contributionsElsewhere && !ok.contributionsElsewhere) {
    changes.push({ kind: "contributions-elsewhere", path: "/sources" });
  }
  return changes;
}

/** The config with every widening change held back: only what the config and the approved settings both allow. */
export function narrowToApproved(config: ResolvedConfig, approved: ApprovedSettings | undefined): ResolvedConfig {
  const ok = approvedLookup(approved);
  const sources = config.sources.filter((s) => ok.source(s));
  const labels = new Set(sources.map((s) => s.label));
  return {
    ...config,
    sources,
    groups: config.groups.map((g) => ({ ...g, sources: g.sources.filter((s) => labels.has(s)) })),
    named: {
      repos: config.named.repos.filter((id) => ok.repos.has(id)),
      owners: config.named.owners.filter((login) => ok.owner(login)),
    },
    private: {
      ...config.private,
      anonymousRows: config.private.anonymousRows.flatMap((row) => {
        const was = ok.rows.get(row.id);
        return was === undefined ? [] : [{ ...row, show: rank(row.show) > rank(was) ? was : row.show }];
      }),
      showCount: config.private.showCount && ok.showCount,
    },
    firstReviewTimes: config.firstReviewTimes && ok.firstReviewTimes,
    splitCard: config.splitCard && ok.splitCard,
    contributionsElsewhere: config.contributionsElsewhere && ok.contributionsElsewhere,
  };
}

interface SourceIdentity {
  readonly label: string;
  readonly kind: string;
  readonly secret: string;
}

interface ApprovedLookup {
  readonly source: (s: SourceIdentity) => boolean;
  readonly repos: ReadonlySet<string>;
  readonly owner: (login: string) => boolean;
  readonly rows: ReadonlyMap<string, AnonymousShowLevel>;
  readonly showCount: boolean;
  readonly firstReviewTimes: boolean;
  readonly splitCard: boolean;
  readonly contributionsElsewhere: boolean;
}

/**
 * What the approved settings allow, in one place so the gate and the narrowing can't disagree. A source is approved
 * by its label, kind and secret name together; an owner's login is compared without case.
 */
function approvedLookup(approved: ApprovedSettings | undefined): ApprovedLookup {
  const sourceKey = (s: SourceIdentity) => `${s.label}\n${s.kind}\n${s.secret}`;
  const sources = new Set((approved?.sources ?? []).map(sourceKey));
  const owners = new Set((approved?.namedOwners ?? []).map((o) => o.toLowerCase()));
  return {
    source: (s) => sources.has(sourceKey(s)),
    repos: new Set(approved?.namedRepos ?? []),
    owner: (login: string) => owners.has(login.toLowerCase()),
    rows: new Map((approved?.anonymousRows ?? []).map((r) => [r.id, r.show])),
    showCount: approved?.showCount === true,
    firstReviewTimes: approved?.firstReviewTimes === true,
    splitCard: approved?.splitCard === true,
    contributionsElsewhere: approved?.contributionsElsewhere === true,
  };
}

/** One line per change, for the run summary: where it is in tallied.yml and what it does. */
export function describeChange(change: WideningChange): string {
  switch (change.kind) {
    case "source":
      return `${change.path}: a new source`;
    case "named-repo":
      return `${change.path}: a new named repo`;
    case "named-owner":
      return `${change.path}: a new named owner`;
    case "anonymous-row":
      return `${change.path}: a new anonymous row, showing ${change.show}`;
    case "anonymous-show":
      return `${change.path}: an anonymous row raised from ${change.from} to ${change.to}`;
    case "show-count":
      return `${change.path}: the private-repo count turned on`;
    case "first-review-times":
      return `${change.path}: first-review times, a collaborator's timing, turned on`;
    case "split-card":
      return `${change.path}: the Split card, your public against your private work, published for the first time`;
    case "contributions-elsewhere":
      return `${change.path}: contributions elsewhere turned on, daily counts of your work in private repos no source reads`;
    case "private-group":
      return `${change.path}: a group whose only active repo is private, so its row would be that repo's figures and languages`;
  }
}

function rank(level: AnonymousShowLevel): number {
  return ANONYMOUS_SHOW_LEVELS.indexOf(level);
}
