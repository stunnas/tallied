// The widening gate's one rule that activity decides, not tallied.yml (DEC-067 → Amended (Settings fields)): a group
// whose only active repo is private. Its row is then that repo's own figures and languages under the group's label, as
// an anonymous row at "everything" would show them, so it waits for the owner's approval like one.
//
// A group's active repos are the repos it counts with any activity in what the run collected, so the run checks it on
// every run, and a group whose public repos go quiet waits too. Two private repos are left out of the rule, since the
// group would show nothing their own rows don't: a named repo, and an anonymous row the published config shows at
// "everything". A group with more than one active repo isn't held, though its figures less another row's can still be
// worked out (DEC-067 → Amended (simple) accepted that).
//
// The approval is recorded in the data file's settings as the group's label and the repo's fingerprint: a keyed hash of
// its node ID, made by the Action with the TALLIED_FINGERPRINT_KEY secret (fingerprint.ts there). The ID itself is
// published only when tallied.yml lists it, and a repo a group reaches through a source isn't listed, so it never is.
// Without the key no one can work a fingerprint out, from an ID or back to one. A different private repo becoming the
// group's only active one has a different fingerprint, so the group waits again. Without the key the run can't make a
// fingerprint, so such a group waits whether or not the run approves.
//
// A group that waits is still listed in settings.groups, but gets no daily rows.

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

/** Makes a repo's fingerprint from its node ID, with the run's key. */
export type Fingerprint = (repoId: string) => string;

/** The groups whose only active repo is private, and which the rule doesn't leave out, in tallied.yml's order. */
export function soleRepoGroups(collected: Collected, config: ResolvedConfig): SoleRepoGroup[] {
  const active = new Set(collected.days.filter((day) => hasActivity(day)).map((day) => day.repo));
  const named = new Set(config.named.repos);
  const everything = new Set(
    config.private.anonymousRows.filter((row) => row.show === "everything").map((row) => row.id),
  );
  const result: SoleRepoGroup[] = [];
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
    const entry = { label: group.label, fingerprint: fingerprint(group.repo) };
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
