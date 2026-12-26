// The widening gate's one rule that activity decides, not tallied.yml: a group whose only active repo is private. Its
// row is then that repo's own figures and languages under the group's label, as an anonymous row at "everything" would
// show them, so it waits for the owner's approval like one.
//
// A group's active repos are the repos it counts with any activity in what the run collected, so the run checks it on
// every run, and a group whose public repos go quiet waits too. Three cases are left out, since the group would show
// nothing else does already: a named repo and an anonymous row the published config shows at "everything" (their own
// rows show everything, except while firstReviewTimes is on: a group row has first-review times and a private repo's
// own row never does, so then these wait too), and the account's only active repo of all (the all-groups row, always published, is then its
// row, sessions included; subtracting public repos' rows wouldn't do, as sessions span repos and don't subtract).
// Holding a group stops only its own row: figures that other published rows give by
// subtraction, such as a group with more than one active repo less another row, can still be worked out, and a group
// with an active public repo isn't held, so on a day that repo is quiet its row is the private repo's day. That is
// accepted, since holding every such group would make groups useless.
//
// The approval is recorded in the data file's settings as the group's label and a fingerprint: a keyed hash of the
// label and the repo's node ID, made by the Action with the TALLIED_FINGERPRINT_KEY secret (fingerprint.ts there). The
// ID itself is published only when tallied.yml lists it, and a repo a group reaches through a source isn't listed, so
// it never is. Without the key no one can work a fingerprint out, from an ID or back to one, and with the label in it
// two groups showing the same repo don't share one. A different private repo becoming the group's only active one
// gives a different fingerprint, so the group waits again. Without the key the run can't make a fingerprint, so such a
// group waits whether or not the run approves.
//
// A group that waits is still listed in settings.groups, but gets no daily rows. The leak test checks the same rule
// with its own copy (leak-shape.ts), from the baseline's approvals and the key, never from the file under test.

import type { ResolvedConfig } from "../schema/config.ts";
import type { DataFile } from "../schema/data-file.ts";
import { type Collected, hasActivity } from "./collected.ts";

/** An approved group whose only active repo is private, as the data file's settings record it. */
export type PrivateGroup = DataFile["settings"]["privateGroups"][number];

/** A group whose only active repo is private, with its place in tallied.yml's groups and that repo's node ID. */
export interface SoleRepoGroup {
  readonly index: number;
  readonly label: string;
  readonly repo: string;
}

/** Makes the fingerprint of a group's only active repo from the group's label and the repo's node ID, with the run's key. */
export type Fingerprint = (label: string, repoId: string) => string;

/** The groups whose only active repo is private, and which the rule doesn't leave out, in tallied.yml's order. */
export function soleRepoGroups(collected: Collected, config: ResolvedConfig): SoleRepoGroup[] {
  const active = new Set<string>();
  for (const day of collected.days) if (!active.has(day.repo) && hasActivity(day)) active.add(day.repo);
  // A group row has first-review times, which a private repo's own row never shows, so with them on, named repos and
  // everything rows aren't skipped.
  const named = new Set(config.firstReviewTimes ? [] : config.named.repos);
  const everything = new Set(
    config.firstReviewTimes
      ? []
      : config.private.anonymousRows.filter((row) => row.show === "everything").map((row) => row.id),
  );
  const result: SoleRepoGroup[] = [];
  // With one active repo in all, the all-groups row is that repo's row already.
  if (active.size < 2) return result;
  config.groups.forEach((group, index) => {
    const members = collected.repos.filter((repo) => active.has(repo.id) && repo.groups.includes(group.label));
    const only = members.length === 1 ? members[0] : undefined;
    if (only?.private === true && !named.has(only.id) && !everything.has(only.id)) {
      result.push({ index, label: group.label, repo: only.id });
    }
  });
  return result;
}

/** What the gate decided for the groups soleRepoGroups gives. */
export interface GroupGate {
  /** The groups this run publishes, for the data file's settings: each one approved before, or on this run. */
  readonly published: readonly PrivateGroup[];
  /** The labels of the groups that wait: listed, with no daily rows. */
  readonly held: ReadonlySet<string>;
  /** The groups not approved before, by their place (such as /groups/1), approved on this run or waiting. */
  readonly changes: readonly { readonly kind: "private-group"; readonly path: string }[];
  /** The groups that wait because the run has no key to make a fingerprint with, by their place. */
  readonly withoutKey: readonly string[];
}

/**
 * Which of `groups` publish: a group approved before (its label with the same fingerprint) does, and so, on a run that
 * approves, does each new one; the rest wait. Without `fingerprint` every one waits.
 */
export function gateGroups(
  groups: readonly SoleRepoGroup[],
  approved: DataFile["settings"] | undefined,
  approve: boolean,
  fingerprint: Fingerprint | undefined,
): GroupGate {
  const before = new Set((approved?.privateGroups ?? []).map((g) => `${g.label}\n${g.fingerprint}`));
  const published: PrivateGroup[] = [];
  const held = new Set<string>();
  const changes: { kind: "private-group"; path: string }[] = [];
  const withoutKey: string[] = [];
  for (const group of groups) {
    const path = `/groups/${group.index}`;
    if (fingerprint === undefined) {
      held.add(group.label);
      withoutKey.push(path);
      continue;
    }
    const entry = { label: group.label, fingerprint: fingerprint(group.label, group.repo) };
    if (before.has(`${entry.label}\n${entry.fingerprint}`)) {
      published.push(entry);
      continue;
    }
    changes.push({ kind: "private-group", path });
    if (approve) published.push(entry);
    else held.add(group.label);
  }
  return { published, held, changes, withoutKey };
}
