// What each change in Settings' draft does to what strangers see, as one of three marks:
//
// - Waits for approval: a change core's widening rule holds (packages/core's widening.ts, the code the run uses),
//   against the approved settings in the deployed tallied.json. Only the draft's own: a change already in tallied.yml
//   as opened is the Overview's Approve and run's to show. Of Settings' controls, Privacy's make these (the count
//   turned on, a private project's level raised past what's approved, or a new anonymous row), and Names and
//   reviews' (a new owner or named repo, or first-review times turned on); the other widening kinds come only from a
//   draft edited outside Settings' controls so far.
// - Shows more, no approval: a change that shows more and that the run publishes without asking. Count repos you don't
//   own turned on, an excluded path taken off, which counts its lines again, and Privacy's count, a project's level,
//   an owner, a named repo or first-review times put back to what's approved.
// - Shows less: a change that shows less, published on the next run; past days' files stay where they were published.
//   Count repos you don't own turned off, an excluded path added, Privacy's count or a project's level lowered from
//   what the run publishes now, a published anonymous row removed, and a published owner, named repo or first-review
//   times taken off.
//
// - Groups: a group added, a source or repo added to one, or its own Count repos you don't own turned on, shows more;
//   the opposite shows less. One waits: a group approved with one private repo and then renamed, since the approval
//   holds the label, and a group whose one repo, by ID, is new to it, if that repo is private and active (the run
//   decides that from activity, so Settings marks it as a possibility).
// - Languages: a language hidden shows less and one shown again shows more; Languages before Other shows more or less
//   where the cards then name more or fewer languages (past the 4 they have room for, none); and the smallest share
//   named shows more lowered and less raised. None waits: tallied.json keeps every language, so these change only what
//   the cards and the dashboard name.
//
// Lines in shared commits, the time zone and the publishing hour get none: they change how or when your own work is
// counted, not what's shown. Each mark names its setting by place, as Settings names it, never by a node ID or a
// private repo's name, so Review and save and Save's PR text can show it.
import {
  ANONYMOUS_SHOW_LEVELS,
  type AnonymousShowLevel,
  type ApprovedSettings,
  narrowToApproved,
  REPO_NODE_ID,
  type ResolvedConfig,
  type WideningChange,
  wideningChanges,
} from "@tallied/core";

import type { Draft } from "./settings-draft.ts";
import { type DraftGroups, draftGroups, type ShownGroup } from "./settings-groups.ts";
import { NAMES, SHOW_LEVELS } from "./settings-labels.ts";
import { namedCount, percentText } from "./settings-languages.ts";
import { ownerKey } from "./settings-names.ts";

export type MarkKind = "waits" | "more" | "less";

/** The marks in the order Settings lists them: what waits, then what shows more, then what shows less. */
export const MARK_ORDER: readonly MarkKind[] = ["waits", "more", "less"];

/** Each mark's words, as its chip says it. */
export const MARK_NAMES: Readonly<Record<MarkKind, string>> = {
  waits: "Waits for approval",
  more: "Shows more, no approval",
  less: "Shows less",
};

/** Each mark's heading in Save's PR text. */
export const MARK_HEADINGS: Readonly<Record<MarkKind, string>> = {
  waits: "Waits for approval after merge",
  more: "Shows more on the next run",
  less: "Shows less on the next run",
};

/** What each mark's changes mean: beside its chip in Review and save's Changes tab, and under its heading in Save's PR text. */
export const MARK_NOTES: Readonly<Record<MarkKind, string>> = {
  waits: `The run holds these until you start it by hand with "Approve waiting changes" ticked: Approve and run, on the dashboard's Overview.`,
  more: "The next run publishes these without asking.",
  less: "Past days' files keep what they published, in the tallied branch's history and wherever they were copied.",
};

/** The settings a mark can be on: Settings' own, and each of core's widening kinds, of which Settings edits all but sources, the Split card and contributions elsewhere so far. */
export type MarkedSetting =
  | "countReposYouDontOwn"
  | "exclude"
  | "groups"
  | "languages-hide"
  | "languages-top"
  | "languages-min-share"
  | WideningChange["kind"];

/** One marked change: its mark, the setting it's on, and what it does in words, by place only. */
export interface Mark {
  readonly kind: MarkKind;
  readonly setting: MarkedSetting;
  readonly text: string;
  /** The excluded path an excluded path's mark is for, so What strangers see can mark that path's row alone. */
  readonly path?: string;
  /** The anonymous row's number a row's mark is for, so Privacy can mark that row alone. */
  readonly number?: number;
  /**
   * The owner's login, in lower case, the named repo's node ID or the hidden language's name a mark is for, so Names
   * and reviews or Languages can mark that one alone. A login or a node ID is never in the mark's words, which Save's
   * PR text shows; a language's name may be, as tallied.json publishes it.
   */
  readonly item?: string;
}

/** The marks the draft's changes get, in the order Settings lists them: what waits, then the rest by setting. */
export function marksOf(draft: Draft, approved: ApprovedSettings): Mark[] {
  const groups = groupMarks(draftGroups(draft.original, draft.opened), draftGroups(draft.text, draft.config), approved);
  return [
    ...waitingMarks(draft.opened, draft.config, approved),
    ...groups.filter((mark) => mark.kind === "waits"),
    ...ungatedMarks(draft.opened, draft.config, approved),
    ...groups.filter((mark) => mark.kind !== "waits"),
  ];
}

/** The draft's widening changes that tallied.yml as opened didn't already have, each named by its place. */
export function waitingMarks(opened: ResolvedConfig, draft: ResolvedConfig, approved: ApprovedSettings): Mark[] {
  const before = new Set(wideningChanges(opened, approved).map((change) => identity(opened, change)));
  return wideningChanges(draft, approved)
    .filter((change) => !before.has(identity(draft, change)))
    .map((change) => {
      const number = rowNumber(draft, change);
      const item = itemOf(draft, change);
      return {
        kind: "waits",
        setting: change.kind,
        text: placeText(draft, change),
        ...(number === undefined ? {} : { number }),
        ...(item === undefined ? {} : { item }),
      };
    });
}

/** The owner (in lower case) or named repo a widening change is on, or undefined for a change on any other setting. */
function itemOf(config: ResolvedConfig, change: WideningChange): string | undefined {
  if (change.kind === "named-owner") {
    const login = config.named.owners[itemAt(change.path) ?? -1];
    return login === undefined ? undefined : ownerKey(login);
  }
  if (change.kind === "named-repo") return config.named.repos[itemAt(change.path) ?? -1];
  return undefined;
}

/** The number of the anonymous row a widening change is on, or undefined for a change on any other setting. */
function rowNumber(config: ResolvedConfig, change: WideningChange): number | undefined {
  if (change.kind !== "anonymous-row" && change.kind !== "anonymous-show") return undefined;
  return config.private.anonymousRows[itemAt(change.path) ?? -1]?.number;
}

/**
 * The changes that show more or less without approval, from Settings' own settings. Privacy's are worked out from
 * what the run would publish (narrowed to what's approved), so a change past that, which core's rule holds and
 * waitingMarks marks, isn't counted here, and nor is a change still waiting in the file as opened.
 */
export function ungatedMarks(opened: ResolvedConfig, draft: ResolvedConfig, approved: ApprovedSettings): Mark[] {
  const marks: Mark[] = [];
  // Privacy by what the run would publish: each config narrowed to the approved settings, core's own rule, so a change
  // that's still waiting in the file as opened isn't counted as published, before or after.
  const published = narrowToApproved(opened, approved);
  const next = narrowToApproved(draft, approved);
  if (published.private.showCount !== next.private.showCount)
    marks.push(
      next.private.showCount
        ? { kind: "more", setting: "show-count", text: `${NAMES.showCount}: turned on, as already approved` }
        : { kind: "less", setting: "show-count", text: `${NAMES.showCount}: turned off, the count stops publishing` },
    );
  // Each published row whose published level moves: down shows less, up (only ever to what's approved) shows more.
  const levelWas = new Map(published.private.anonymousRows.map((row) => [row.id, row.show]));
  for (const row of next.private.anonymousRows) {
    const before = levelWas.get(row.id);
    if (before === undefined || before === row.show) continue;
    const words = `Private project ${row.number}: ${SHOW_LEVELS[before]} to ${SHOW_LEVELS[row.show]}`;
    marks.push(
      rank(row.show) < rank(before)
        ? { kind: "less", setting: "anonymous-show", number: row.number, text: `${words}, lowered` }
        : { kind: "more", setting: "anonymous-show", number: row.number, text: `${words}, as already approved` },
    );
  }
  // A published row the draft drops stops showing.
  const kept = new Set(next.private.anonymousRows.map((row) => row.id));
  for (const row of published.private.anonymousRows)
    if (!kept.has(row.id))
      marks.push({
        kind: "less",
        setting: "anonymous-row",
        number: row.number,
        text: `Private project ${row.number}: no longer shown`,
      });
  // Names and reviews by what the run would publish, as Privacy's: an owner or named repo taken off shows less, one put
  // back as already approved shows more. Each is named by its place in tallied.yml's list, as opened for one taken off
  // and as the draft has it for one put back, never by its login or ID.
  const ownersWere = published.named.owners.map(ownerKey);
  const ownersAre = next.named.owners.map(ownerKey);
  const placeIn = (list: readonly string[], key: string) => list.map(ownerKey).indexOf(key) + 1;
  for (const login of ownersWere)
    if (!ownersAre.includes(login))
      marks.push({
        kind: "less",
        setting: "named-owner",
        item: login,
        text: `${NAMES.namedOwners}, owner ${placeIn(opened.named.owners, login)}: taken off, its public repos count as private`,
      });
  for (const login of ownersAre)
    if (!ownersWere.includes(login))
      marks.push({
        kind: "more",
        setting: "named-owner",
        item: login,
        text: `${NAMES.namedOwners}, owner ${placeIn(draft.named.owners, login)}: put back, as already approved`,
      });
  for (const id of published.named.repos)
    if (!next.named.repos.includes(id))
      marks.push({
        kind: "less",
        setting: "named-repo",
        item: id,
        text: `${NAMES.namedRepos}, repo ${opened.named.repos.indexOf(id) + 1}: taken off, counted but no longer named`,
      });
  for (const id of next.named.repos)
    if (!published.named.repos.includes(id))
      marks.push({
        kind: "more",
        setting: "named-repo",
        item: id,
        text: `${NAMES.namedRepos}, repo ${draft.named.repos.indexOf(id) + 1}: put back, as already approved`,
      });
  if (published.firstReviewTimes !== next.firstReviewTimes)
    marks.push(
      next.firstReviewTimes
        ? {
            kind: "more",
            setting: "first-review-times",
            text: `${NAMES.firstReviewTimes}: turned on, as already approved`,
          }
        : {
            kind: "less",
            setting: "first-review-times",
            text: `${NAMES.firstReviewTimes}: turned off, the times stop publishing`,
          },
    );
  if (opened.countReposYouDontOwn !== draft.countReposYouDontOwn) {
    marks.push(
      draft.countReposYouDontOwn
        ? {
            kind: "more",
            setting: "countReposYouDontOwn",
            text: `${NAMES.countReposYouDontOwn} turned on: your work in repos you don't own counts`,
          }
        : {
            kind: "less",
            setting: "countReposYouDontOwn",
            text: `${NAMES.countReposYouDontOwn} turned off: your work in repos you don't own stops counting`,
          },
    );
  }
  // A path listed twice counts as one: either way its lines are left out.
  const was = new Set(opened.exclude);
  const is = new Set(draft.exclude);
  for (const path of was)
    if (!is.has(path))
      marks.push({
        kind: "more",
        setting: "exclude",
        path,
        text: `${NAMES.exclude}: ${path} taken off, its lines count again`,
      });
  for (const path of is)
    if (!was.has(path))
      marks.push({
        kind: "less",
        setting: "exclude",
        path,
        text: `${NAMES.exclude}: ${path} added, its lines are left out`,
      });
  marks.push(...languageMarks(opened.languages, draft.languages));
  return marks;
}

/**
 * The Groups section's marks, against the groups as opened and the approved settings: each by its group's label, which
 * tallied.json publishes, and a repo by owner/name or by its place, never by its ID. A group keeps its place across a
 * rename, as settings-groups.ts's groupStatuses has it, so a renamed group's other changes are still its own.
 */
export function groupMarks(opened: DraftGroups, draft: DraftGroups, approved: ApprovedSettings): Mark[] {
  if (opened.implicit && draft.implicit) return [];
  const marks: Mark[] = [];
  const approvedPrivate = new Set(approved.privateGroups.map((group) => group.label));
  const sameLength = opened.groups.length === draft.groups.length;
  const draftLabels = new Set(draft.groups.map((group) => group.label));
  const repoWords = (repo: string, at: number) => (REPO_NODE_ID.test(repo) ? `repo ${at + 1}, by its ID` : repo);
  draft.groups.forEach((group, i) => {
    const item = `group:${group.label}`;
    const named = `Group ${group.label}`;
    const before = sameLength ? opened.groups[i] : opened.groups.find((each) => each.label === group.label);
    if (before === undefined) {
      marks.push({ kind: "more", setting: "groups", item, text: `${named}: a new group, with its own row` });
    } else if (before.label !== group.label && approvedPrivate.has(before.label)) {
      marks.push({
        kind: "waits",
        setting: "private-group",
        item,
        text: `${named}: renamed from ${before.label}, approved with one private repo, so the new name waits`,
      });
    }
    const was: ShownGroup = before ?? { label: group.label, sources: [], repos: [], countReposYouDontOwn: undefined };
    for (const source of group.sources)
      if (!was.sources.includes(source))
        marks.push({ kind: "more", setting: "groups", item, text: `${named}: source ${source} added` });
    for (const source of was.sources)
      if (!group.sources.includes(source))
        marks.push({ kind: "less", setting: "groups", item, text: `${named}: source ${source} taken out` });
    group.repos.forEach((repo, at) => {
      if (!was.repos.includes(repo))
        marks.push({ kind: "more", setting: "groups", item, text: `${named}: ${repoWords(repo, at)} added` });
    });
    was.repos.forEach((repo, at) => {
      if (!group.repos.includes(repo))
        marks.push({ kind: "less", setting: "groups", item, text: `${named}: ${repoWords(repo, at)} taken out` });
    });
    const oneRepo = group.sources.length === 0 && group.repos.length === 1 && REPO_NODE_ID.test(group.repos[0] ?? "");
    const repoNew = before === undefined || before.sources.length !== 0 || before.repos[0] !== group.repos[0];
    if (oneRepo && repoNew && !approvedPrivate.has(group.label))
      marks.push({
        kind: "waits",
        setting: "private-group",
        item,
        text: `${named}: its one repo, by its ID, waits for approval if it's private and active`,
      });
    if (
      before !== undefined &&
      group.countReposYouDontOwn !== undefined &&
      was.countReposYouDontOwn !== group.countReposYouDontOwn
    )
      marks.push(
        group.countReposYouDontOwn
          ? { kind: "more", setting: "groups", item, text: `${named}: ${NAMES.countReposYouDontOwn} turned on` }
          : { kind: "less", setting: "groups", item, text: `${named}: ${NAMES.countReposYouDontOwn} turned off` },
      );
  });
  // A group the draft doesn't have at its place, or by its label, was removed.
  opened.groups.forEach((group, i) => {
    if (sameLength ? draft.groups[i] === undefined : !draftLabels.has(group.label))
      marks.push({
        kind: "less",
        setting: "groups",
        item: `group:${group.label}`,
        text: `Group ${group.label}: removed, its row stops publishing`,
      });
  });
  return marks;
}

/**
 * The Languages section's marks: each language hidden or shown again, by its name, which tallied.json publishes;
 * Languages before Other where the cards then name more or fewer languages (past CARD_LANGUAGES they name no more, as
 * they have room for no more, so moving it there gets no mark); and the smallest share named, lowered or raised, by
 * the setting alone, since what it changes depends on the next run's figures.
 */
export function languageMarks(opened: ResolvedConfig["languages"], draft: ResolvedConfig["languages"]): Mark[] {
  const marks: Mark[] = [];
  if (namedCount(opened.top) !== namedCount(draft.top))
    marks.push({
      kind: namedCount(draft.top) > namedCount(opened.top) ? "more" : "less",
      setting: "languages-top",
      text: `${NAMES.languagesTop}: ${draft.top}, the cards name ${namedCount(draft.top)}`,
    });
  if (opened.minShare !== draft.minShare) {
    const text = `${NAMES.languagesMinShare}: ${percentText(opened.minShare)} to ${percentText(draft.minShare)}`;
    marks.push(
      draft.minShare < opened.minShare
        ? { kind: "more", setting: "languages-min-share", text: `${text}, smaller languages may be named` }
        : { kind: "less", setting: "languages-min-share", text: `${text}, more may go to Other` },
    );
  }
  for (const name of new Set(draft.hide))
    if (!opened.hide.includes(name))
      marks.push({
        kind: "less",
        setting: "languages-hide",
        item: name,
        text: `${NAMES.languagesHide}: ${name}, kept off the cards and the dashboard`,
      });
  for (const name of new Set(opened.hide))
    if (!draft.hide.includes(name))
      marks.push({
        kind: "more",
        setting: "languages-hide",
        item: name,
        text: `${NAMES.languagesHide}: ${name} shown again on the cards and the dashboard`,
      });
  return marks;
}

const rank = (level: AnonymousShowLevel) => ANONYMOUS_SHOW_LEVELS.indexOf(level);

/** The value at a widening change's place in a config, for telling one change from another across two configs. */
function identity(config: ResolvedConfig, change: WideningChange): string {
  const at = itemAt(change.path);
  switch (change.kind) {
    case "source": {
      const source = config.sources[at ?? -1];
      return `source ${source?.label} ${source?.kind} ${source?.secret}`;
    }
    case "named-repo":
      return `named-repo ${config.named.repos[at ?? -1]}`;
    case "named-owner":
      return `named-owner ${config.named.owners[at ?? -1]?.toLowerCase()}`;
    case "anonymous-row":
    case "anonymous-show": {
      const row = config.private.anonymousRows[at ?? -1];
      return `${change.kind} ${row?.id} ${row?.show}`;
    }
    default:
      return change.kind;
  }
}

/** The list index a widening change's path ends with (`/named/repos/2` is 2), or undefined for a single setting. */
function itemAt(path: string): number | undefined {
  const last = path.split("/").at(-1);
  return last !== undefined && /^\d+$/.test(last) ? Number(last) : undefined;
}

/**
 * A widening change in words, by its place in Settings: an anonymous row by its number, a source, named repo or owner
 * by its place in its list, never by a node ID, a login or a secret's name. Core's describeChange names it by its path
 * in tallied.yml instead, for the run's summary.
 */
export function placeText(config: ResolvedConfig, change: WideningChange): string {
  const at = (itemAt(change.path) ?? 0) + 1;
  switch (change.kind) {
    case "source":
      return `Source ${at}: a new source, or a source given another secret`;
    case "named-repo":
      return `${NAMES.namedRepos}, repo ${at}: a new one, its name and figures published`;
    case "named-owner":
      return `${NAMES.namedOwners}, owner ${at}: a new owner, whose public repos show by name`;
    case "anonymous-row": {
      const row = config.private.anonymousRows[at - 1];
      return `Private project ${row?.number ?? at}: a new anonymous row, showing ${SHOW_LEVELS[change.show]}`;
    }
    case "anonymous-show": {
      const row = config.private.anonymousRows[at - 1];
      return `Private project ${row?.number ?? at}: raised from ${SHOW_LEVELS[change.from]} to ${SHOW_LEVELS[change.to]}`;
    }
    case "show-count":
      return "Publish how many private repos: turned on";
    case "first-review-times":
      return `${NAMES.firstReviewTimes}: turned on, a collaborator's timing`;
    case "split-card":
      return "The Split card: your public against your private work, published for the first time";
    case "contributions-elsewhere":
      return "Contributions elsewhere: daily counts of your work in private repos no source reads";
    // Settings never sees this one: the run finds it from what it collected (core's private-groups.ts).
    case "private-group":
      return `Group ${at}: its only active repo is private, so its row would be that repo's figures`;
  }
}

/** The marks on any of `settings`, each kind once, in MARK_ORDER: what a control or a row shows. */
export function kindsFor(marks: readonly Mark[], settings: readonly MarkedSetting[]): MarkKind[] {
  const kinds = new Set(marks.filter((mark) => settings.includes(mark.setting)).map((mark) => mark.kind));
  return MARK_ORDER.filter((kind) => kinds.has(kind));
}

/** The marks grouped by kind, in the order Save's PR text lists them, leaving out empty groups. */
export function byKind(marks: readonly Mark[]): { readonly kind: MarkKind; readonly marks: readonly Mark[] }[] {
  return MARK_ORDER.map((kind) => ({ kind, marks: marks.filter((mark) => mark.kind === kind) })).filter(
    (group) => group.marks.length > 0,
  );
}

/**
 * The marks `after` gives that `before` didn't, in words for the status line. Only a kind of mark a setting didn't have
 * before counts, so typing in an excluded path's field, which makes a new mark text on every key, says it once.
 */
export function newMarksText(before: readonly Mark[], after: readonly Mark[]): string {
  const kindOn = (mark: Mark) => `${mark.setting} ${mark.kind}`;
  const had = new Set(before.map(kindOn));
  const added = new Map<string, Mark>();
  for (const mark of after) if (!had.has(kindOn(mark)) && !added.has(kindOn(mark))) added.set(kindOn(mark), mark);
  return [...added.values()].map((mark) => `${MARK_NAMES[mark.kind]}: ${mark.text}.`).join(" ");
}
