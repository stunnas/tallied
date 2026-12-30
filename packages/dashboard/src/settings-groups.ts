// Settings' Groups section, worked out: the groups tallied.yml lists, as the draft's text has them, so each group's
// place is its place in the text, which edits go by; what the last publish shows for each; whether the run held one
// for approval (tallied.json's heldGroups); and the edits that add, rename and remove a group, its sources and its
// repos. A group renamed or removed takes the extra cards that count it along (cards.scoped), so the file stays one
// the run takes.
//
// Groups don't wait for approval, but for one case the run decides from activity: a group whose only active repo is
// private (core's private-groups.ts). Settings can't see activity, so it marks only what it can tell from the file: a
// group approved that way and then renamed, since the approval holds the label; and a group whose one repo, given by
// its ID, is new to it, which waits if that repo is private and active. Signed out, Settings shows each group's label
// and the commits the last publish counted for it, never a repo's ID or which repos a private group holds.
import {
  activityCounts,
  type DataFile,
  DEFAULTS,
  PUBLIC_REPO_NAME,
  pastYear,
  REPO_NODE_ID,
  type ResolvedConfig,
} from "@tallied/core";
import { type ConfigEdit, valueAt } from "@tallied/core/edit-config";

/** The most groups tallied.yml may list, as its schema allows. */
export { MAX_GROUPS } from "@tallied/core";

/** One group as Settings shows it on a draft: its label, sources and repos as the text lists them. */
export interface ShownGroup {
  readonly label: string;
  readonly sources: readonly string[];
  readonly repos: readonly string[];
  /** The group's own Count repos you don't own, or undefined while it follows the file's. */
  readonly countReposYouDontOwn: boolean | undefined;
}

/** The groups a draft's text lists; `implicit` while it lists none, so one group, All, holds every source. */
export interface DraftGroups {
  readonly groups: readonly ShownGroup[];
  readonly implicit: boolean;
}

const strings = (value: unknown): readonly string[] =>
  Array.isArray(value) && value.every((each) => typeof each === "string") ? value : [];

/**
 * The groups as the text lists them. While the text's list isn't one of groups, as in a file edited by hand that the
 * run would refuse, the last valid config's.
 */
export function draftGroups(text: string, config: ResolvedConfig): DraftGroups {
  const listed = valueAt(text, ["groups"]);
  if (listed === undefined)
    return {
      implicit: true,
      groups: [
        {
          label: DEFAULTS.groupLabel,
          sources: config.sources.map((source) => source.label),
          repos: [],
          countReposYouDontOwn: undefined,
        },
      ],
    };
  const isGroup = (group: unknown): group is Record<string, unknown> =>
    typeof group === "object" && group !== null && typeof (group as { label?: unknown }).label === "string";
  if (Array.isArray(listed) && listed.every(isGroup))
    return {
      implicit: false,
      groups: listed.map((group) => ({
        label: group.label as string,
        sources: strings(group.sources),
        repos: strings(group.repos),
        countReposYouDontOwn: typeof group.countReposYouDontOwn === "boolean" ? group.countReposYouDontOwn : undefined,
      })),
    };
  return {
    implicit: false,
    groups: config.groups.map((group) => ({
      label: group.label,
      sources: group.sources,
      repos: group.repos,
      countReposYouDontOwn: group.countReposYouDontOwn,
    })),
  };
}

/**
 * Which group as opened each draft group is, and which opened groups the draft dropped. A group is matched by its label
 * first. A draft group left over is a rename of the group at its own place when that group was left over too, its old
 * label is gone from the draft and its new one wasn't opened: a group keeps its place across a rename. Anything else is
 * a group added or removed. The Groups section, its marks and Review and save all pair groups this one way.
 */
export interface GroupPairs {
  /** For each draft group, by place, the opened group it is, or undefined for one added. */
  readonly before: readonly (ShownGroup | undefined)[];
  /** The opened groups the draft doesn't have. */
  readonly removed: readonly ShownGroup[];
}

export function pairGroups(opened: readonly ShownGroup[], draft: readonly ShownGroup[]): GroupPairs {
  const openedLabels = new Set(opened.map((group) => group.label));
  const draftLabels = new Set(draft.map((group) => group.label));
  const taken = new Set<number>();
  const before = draft.map((group) => {
    const at = opened.findIndex((each, k) => !taken.has(k) && each.label === group.label);
    if (at < 0) return undefined;
    taken.add(at);
    return opened[at];
  });
  draft.forEach((group, i) => {
    const there = opened[i];
    if (before[i] !== undefined || there === undefined || taken.has(i)) return;
    if (draftLabels.has(there.label) || openedLabels.has(group.label)) return;
    taken.add(i);
    before[i] = there;
  });
  return { before, removed: opened.filter((_, k) => !taken.has(k)) };
}

/**
 * Why a draft group waits for approval, from what Settings can tell: renamed after its approval with one private repo,
 * since the approval holds the label, or holding one repo, by its ID, that's new to it and not approved under its
 * label, which the run holds if that repo is private and active. `before` is the group as opened, if it was.
 */
export function groupWaits(
  group: ShownGroup,
  before: ShownGroup | undefined,
  approved: ReadonlySet<string>,
): "renamed" | "one-repo" | undefined {
  if (before !== undefined && before.label !== group.label && approved.has(before.label)) return "renamed";
  const oneRepo = group.sources.length === 0 && group.repos.length === 1 && REPO_NODE_ID.test(group.repos[0] ?? "");
  const repoNew = before === undefined || before.sources.length !== 0 || before.repos[0] !== group.repos[0];
  return oneRepo && repoNew && !approved.has(group.label) ? "one-repo" : undefined;
}

/** A repo of a group in words, by owner/name or by its place, never by its ID. */
export const repoWords = (repo: string, at: number): string =>
  REPO_NODE_ID.test(repo) ? `Repo ${at + 1}, by its ID` : repo;

/** What a group is in the draft: held by the last run, renamed, why it waits, and the extra cards that count it. */
export interface GroupStatus {
  /** The run held it for approval: tallied.json's heldGroups names it. */
  readonly held: boolean;
  /** Its label as opened, when the draft renamed it. */
  readonly renamedFrom: string | undefined;
  /** Why it waits for approval, when the draft makes it wait (groupWaits). */
  readonly waits: "renamed" | "one-repo" | undefined;
  /** How many extra cards count it (cards.scoped). */
  readonly cards: number;
}

/** Each draft group's status, against the groups as opened (pairGroups) and the last publish. */
export function groupStatuses(
  draft: readonly ShownGroup[],
  opened: readonly ShownGroup[],
  file: DataFile,
  scoped: ResolvedConfig["cards"]["scoped"],
): GroupStatus[] {
  const held = new Set(file.heldGroups ?? []);
  const approved = new Set(file.settings.privateGroups.map((group) => group.label));
  const { before } = pairGroups(opened, draft);
  return draft.map((group, i) => {
    const was = before[i];
    return {
      held: held.has(group.label),
      renamedFrom: was !== undefined && was.label !== group.label ? was.label : undefined,
      waits: groupWaits(group, was, approved),
      cards: scoped.filter((card) => "group" in card && card.group === group.label).length,
    };
  });
}

/** A label for a new group: the first "Group N" not in use. */
export function newLabel(groups: readonly ShownGroup[]): string {
  const used = new Set(groups.map((group) => group.label));
  for (let n = groups.length + 1; ; n++) if (!used.has(`Group ${n}`)) return `Group ${n}`;
}

/**
 * The edits adding a group at the end, holding the first source, since the run refuses a group with no sources and no
 * repos. While the file lists none, All, which holds every source, is written out first, so adding a group doesn't take
 * every source out of the totals' only group.
 */
export function addGroupEdits(draft: DraftGroups, label: string, firstSource: string): ConfigEdit[] {
  const value = { label, sources: [firstSource] };
  if (draft.implicit) {
    const all = draft.groups[0];
    return [
      { path: ["groups", 0], value: { label: all?.label ?? DEFAULTS.groupLabel, sources: [...(all?.sources ?? [])] } },
      { path: ["groups", 1], value },
    ];
  }
  return [{ path: ["groups", draft.groups.length], value }];
}

/** The places in cards.scoped of the extra cards that count a group, by its label. */
const cardsOf = (scoped: ResolvedConfig["cards"]["scoped"], label: string) =>
  scoped.flatMap((card, i) => ("group" in card && card.group === label ? [i] : []));

/** The edits renaming a group, and every extra card that counts it, so each card follows the new name. */
export function renameEdits(
  index: number,
  from: string,
  to: string,
  scoped: ResolvedConfig["cards"]["scoped"],
): ConfigEdit[] {
  return [
    { path: ["groups", index, "label"], value: to },
    ...cardsOf(scoped, from).map((i) => ({ path: ["cards", "scoped", i, "group"], value: to })),
  ];
}

/**
 * The edits removing a group: the extra cards that count it, the last first so each place stays where it was, then the
 * group. Undefined for the last group, which the file can't do without.
 */
export function removeGroupEdits(
  index: number,
  groups: readonly ShownGroup[],
  scoped: ResolvedConfig["cards"]["scoped"],
): ConfigEdit[] | undefined {
  const group = groups[index];
  if (group === undefined || groups.length <= 1) return undefined;
  return [
    ...cardsOf(scoped, group.label)
      .reverse()
      .map((i) => ({ path: ["cards", "scoped", i] })),
    { path: ["groups", index] },
  ];
}

/** The edits ticking a source into a group, or out of it at every place it's listed, the last first. */
export function sourceEdits(index: number, group: ShownGroup, source: string, on: boolean): ConfigEdit[] {
  if (on)
    return group.sources.includes(source)
      ? []
      : [{ path: ["groups", index, "sources", group.sources.length], value: source }];
  return group.sources
    .flatMap((each, i) => (each === source ? [i] : []))
    .reverse()
    .map((i) => ({ path: ["groups", index, "sources", i] }));
}

/** The edit adding a repo to a group, by its ID or, for a public repo, owner/name. */
export const addRepoEdits = (index: number, group: ShownGroup, repo: string): ConfigEdit[] => [
  { path: ["groups", index, "repos", group.repos.length], value: repo },
];

/** The edit removing a group's repo by its place. */
export const removeRepoEdits = (index: number, at: number): ConfigEdit[] => [{ path: ["groups", index, "repos", at] }];

/** The edit setting a group's own Count repos you don't own. */
export const countEdits = (index: number, on: boolean): ConfigEdit[] => [
  { path: ["groups", index, "countReposYouDontOwn"], value: on },
];

/** A repo as typed into a group: a node ID, a public repo's owner/name, or neither. */
export type RepoTyped = { readonly kind: "id" | "name"; readonly repo: string } | { readonly kind: "neither" };

/** What a typed repo is, after trimming it and taking a github.com address down to owner/name. */
export function repoTyped(typed: string): RepoTyped {
  const trimmed = typed
    .trim()
    .replace(/^https?:\/\/github\.com\//, "")
    .replace(/\/$/, "");
  if (REPO_NODE_ID.test(trimmed)) return { kind: "id", repo: trimmed };
  if (PUBLIC_REPO_NAME.test(trimmed)) return { kind: "name", repo: trimmed };
  return { kind: "neither" };
}

/** Why a typed repo can't be added to a group before GitHub is asked, or undefined when it may be. */
export function repoProblem(typed: string, group: ShownGroup): string | undefined {
  if (typed.trim() === "") return "Type a repo first: owner/name for a public repo, or a private repo's ID.";
  const read = repoTyped(typed);
  if (read.kind === "neither")
    return "That isn't a repo. Type owner/name for a public repo, or a private repo's ID, which starts R_.";
  const key = read.repo.toLowerCase();
  if (group.repos.some((repo) => repo.toLowerCase() === key)) return "That repo is already in this group.";
  return undefined;
}

/** A group's members in words, for its line in the list: its sources, then how many repos and how they're given. */
export function membersText(group: ShownGroup): string {
  const ids = group.repos.filter((repo) => REPO_NODE_ID.test(repo)).length;
  const names = group.repos.length - ids;
  const parts = [
    ...(group.sources.length === 0 ? [] : [group.sources.join(", ")]),
    ...(names === 0 ? [] : [names === 1 ? "1 public repo" : `${names} public repos`]),
    ...(ids === 0 ? [] : [ids === 1 ? "1 repo by ID" : `${ids} repos by ID`]),
  ];
  return parts.length === 0 ? "Nothing in it yet" : parts.join(" · ");
}

/** A published group, signed out: its label, the commits the last publish counted for it, and whether it was held. */
export interface PublishedGroup {
  readonly label: string;
  /** Its commits over the past year, or undefined for a group with no daily rows (held, or quiet). */
  readonly commits: number | undefined;
  readonly held: boolean;
}

/** The groups the last publish lists, each with its year's commits, as the Overview counts them. */
export function publishedGroups(file: DataFile): PublishedGroup[] {
  const held = new Set(file.heldGroups ?? []);
  const year = pastYear(file);
  return file.settings.groups.map(({ label }) => {
    const hasRows = file.days.some((row) => row.group === label);
    return {
      label,
      commits: hasRows ? activityCounts(file, { group: label, ...year }).commits : undefined,
      held: held.has(label),
    };
  });
}
