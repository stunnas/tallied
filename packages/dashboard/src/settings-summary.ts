// What Review and save's Changes tab says in words: each setting Settings shows that the draft changes, as it was
// and as it will be, by Settings' own names and values (settings-labels.ts). Settings it doesn't show aren't named: a
// draft that changes only those has an empty list here, and the review says the lines of tallied.yml show what
// changes. Every change
// Settings' own controls make is listed, a new order of the excluded paths included, so that's a guard.
import { anonymousLabel } from "@tallied/core";
import {
  COLORS_WORDS,
  LAYOUT_WORDS,
  LOGOS_WORDS,
  languageColorsOf,
  MARKS_WORDS,
  MODE_WORDS,
  presetName,
  trophiesText,
} from "./settings-cards.ts";
import type { Shown } from "./settings-draft.ts";
import { pairGroups, repoWords } from "./settings-groups.ts";
import {
  COAUTHORED_LABELS,
  excludedPath,
  hourText,
  NAMES,
  numbersText,
  publishedWords,
  rowLevelText,
  SHOW_LEVELS,
  UNSET_ZONE,
} from "./settings-labels.ts";
import { percentText } from "./settings-languages.ts";
import type { MarkedSetting } from "./settings-marks.ts";
import { ownerKey } from "./settings-names.ts";

/** One change in words: a setting's name, and its value before and after (`undefined` when added or removed). */
export interface Change {
  readonly name: string;
  readonly from: string | undefined;
  readonly to: string | undefined;
  /** The setting a mark can be on (settings-marks.ts), so Review and save can show its mark beside it. */
  readonly setting?: MarkedSetting;
  /** For an excluded path, the path, as its mark names it. */
  readonly path?: string;
  /** For an anonymous row, its number, as its marks name it. */
  readonly number?: number;
  /**
   * For an owner, its login in lower case, for a named repo, its node ID, or for a hidden language, its name, as its
   * marks carry it.
   */
  readonly item?: string;
}

/** A value in words, or undefined where the settings don't carry it. */
const said = <T>(value: T | undefined, words: (value: T) => string) => (value === undefined ? undefined : words(value));
const counted = (value: boolean) => (value ? "Counted" : "Not counted");

/** One owner or named repo, as the summary names it. */
const OWNER = "Owner shown by name";
const NAMED_REPO = "Private repo shown by name";
const HIDDEN = "Hidden language";

/** The settings `after` changes from `before`, in the order Settings lists them. */
export function changesBetween(before: Shown, after: Shown): Change[] {
  const changes: Change[] = [];
  const count = Math.max(before.sources.length, after.sources.length);
  for (let i = 0; i < count; i++) {
    const was = before.sources[i];
    const is = after.sources[i];
    const name = `Source ${i + 1}`;
    if (was?.label !== is?.label) changes.push({ name: `${name}'s label`, from: was?.label, to: is?.label });
    if (was?.secret !== is?.secret) changes.push({ name: `${name}'s secret`, from: was?.secret, to: is?.secret });
  }
  /**
   * A setting with one value, in words, and undefined on published settings that don't carry it; `marked` names it
   * when a mark can be on it (settings-marks.ts).
   */
  const setting = <K extends "countReposYouDontOwn" | "coAuthoredLines" | "scheduleHour">(
    key: K,
    words: (value: NonNullable<Shown[K]>) => string,
    marked?: MarkedSetting,
  ) => {
    if (before[key] !== after[key])
      changes.push({
        name: NAMES[key],
        // `?? undefined` narrows away nothing at run time; it tells the type checker a value here is defined or not.
        from: said(before[key] ?? undefined, words),
        to: said(after[key] ?? undefined, words),
        ...(marked === undefined ? {} : { setting: marked }),
      });
  };
  setting("countReposYouDontOwn", counted, "countReposYouDontOwn");
  setting("coAuthoredLines", (mode) => COAUTHORED_LABELS[mode]);
  // Privacy, as the Privacy section lists it.
  if (before.showCount !== after.showCount)
    changes.push({
      name: NAMES.showCount,
      from: publishedWords(before.showCount),
      to: publishedWords(after.showCount),
      setting: "show-count",
    });
  if (before.anonymousShow !== after.anonymousShow)
    changes.push({
      name: NAMES.anonymousShow,
      from: said(before.anonymousShow, (level) => SHOW_LEVELS[level]),
      to: said(after.anonymousShow, (level) => SHOW_LEVELS[level]),
      setting: "anonymous-show",
    });
  // Each anonymous row by its number, never its ID: added, removed, or given another level of its own.
  const rowWas = new Map(before.anonymousRows.map((row) => [row.number, row]));
  const rowIs = new Map(after.anonymousRows.map((row) => [row.number, row]));
  for (const row of after.anonymousRows) {
    const name = anonymousLabel(row.number);
    const old = rowWas.get(row.number);
    if (old === undefined)
      changes.push({ name, from: undefined, to: rowLevelText(row), setting: "anonymous-row", number: row.number });
    else if (old.level !== row.level)
      changes.push({
        name: `${name}'s level`,
        from: rowLevelText(old),
        to: rowLevelText(row),
        setting: "anonymous-show",
        number: row.number,
      });
  }
  for (const row of before.anonymousRows)
    if (!rowIs.has(row.number))
      changes.push({
        name: anonymousLabel(row.number),
        from: rowLevelText(row),
        to: undefined,
        setting: "anonymous-row",
        number: row.number,
      });
  const retired = (numbers: readonly number[]) => (numbers.length === 0 ? "None" : numbersText(numbers));
  if (retired(before.retiredNumbers) !== retired(after.retiredNumbers))
    changes.push({
      name: NAMES.retiredNumbers,
      from: retired(before.retiredNumbers),
      to: retired(after.retiredNumbers),
    });
  // Names and reviews, as the section lists them: owners by login, which is public, and named repos by place, not ID.
  const ownersWere = before.namedOwners.map(ownerKey);
  const ownersAre = after.namedOwners.map(ownerKey);
  after.namedOwners.forEach((login, i) => {
    if (!ownersWere.includes(ownersAre[i] ?? ""))
      changes.push({ name: OWNER, from: undefined, to: login, setting: "named-owner", item: ownerKey(login) });
  });
  before.namedOwners.forEach((login, i) => {
    if (!ownersAre.includes(ownersWere[i] ?? ""))
      changes.push({ name: OWNER, from: login, to: undefined, setting: "named-owner", item: ownerKey(login) });
  });
  const reposWere = before.namedRepos ?? [];
  const reposAre = after.namedRepos ?? [];
  reposAre.forEach((id, i) => {
    if (!reposWere.includes(id))
      changes.push({
        name: NAMED_REPO,
        from: undefined,
        to: `Repo ${i + 1} by its ID`,
        setting: "named-repo",
        item: id,
      });
  });
  reposWere.forEach((id, i) => {
    if (!reposAre.includes(id))
      changes.push({
        name: NAMED_REPO,
        from: `Repo ${i + 1} by its ID`,
        to: undefined,
        setting: "named-repo",
        item: id,
      });
  });
  if (before.firstReviewTimes !== after.firstReviewTimes)
    changes.push({
      name: NAMES.firstReviewTimes,
      from: publishedWords(before.firstReviewTimes),
      to: publishedWords(after.firstReviewTimes),
      setting: "first-review-times",
    });
  changes.push(...groupChanges(before.groups, after.groups));
  // Languages, as the section lists them: each hidden language by its name, which tallied.json publishes.
  const languagesWere = before.languages;
  const languagesAre = after.languages;
  if (languagesWere !== undefined && languagesAre !== undefined) {
    if (languagesWere.top !== languagesAre.top)
      changes.push({
        name: NAMES.languagesTop,
        from: String(languagesWere.top),
        to: String(languagesAre.top),
        setting: "languages-top",
      });
    if (languagesWere.minShare !== languagesAre.minShare)
      changes.push({
        name: NAMES.languagesMinShare,
        from: percentText(languagesWere.minShare),
        to: percentText(languagesAre.minShare),
        setting: "languages-min-share",
      });
    for (const name of new Set(languagesAre.hide))
      if (!languagesWere.hide.includes(name))
        changes.push({ name: HIDDEN, from: undefined, to: name, setting: "languages-hide", item: name });
    for (const name of new Set(languagesWere.hide))
      if (!languagesAre.hide.includes(name))
        changes.push({ name: HIDDEN, from: name, to: undefined, setting: "languages-hide", item: name });
  }
  changes.push(...cardChanges(before.cards, after.cards));
  if (before.timezone !== after.timezone)
    changes.push({ name: NAMES.timezone, from: before.timezone ?? UNSET_ZONE, to: after.timezone ?? UNSET_ZONE });
  setting("scheduleHour", hourText);
  // Excluded paths by how many times each is listed, so a path listed twice and then once is a change too.
  const tally = (paths: readonly string[] | undefined) => {
    const counts = new Map<string, number>();
    for (const path of paths ?? []) counts.set(path, (counts.get(path) ?? 0) + 1);
    return counts;
  };
  const was = tally(before.exclude);
  const is = tally(after.exclude);
  for (const [path, count] of is)
    for (let n = was.get(path) ?? 0; n < count; n++)
      changes.push({ name: excludedPath(), from: undefined, to: path, setting: "exclude", path });
  for (const [path, count] of was)
    for (let n = is.get(path) ?? 0; n < count; n++)
      changes.push({ name: excludedPath(), from: path, to: undefined, setting: "exclude", path });
  // The same paths in another order (one removed and added back goes last): the order is a change Settings shows too.
  const listed = (paths: readonly string[] | undefined) => (paths ?? []).join(", ");
  const same = [...was].every(([path, count]) => is.get(path) === count) && was.size === is.size;
  const moved = (before.exclude ?? []).some((path, i) => path !== after.exclude?.[i]);
  if (same && moved) changes.push({ name: NAMES.exclude, from: listed(before.exclude), to: listed(after.exclude) });
  return changes;
}

/**
 * The groups' changes, as the Groups section lists them: each group by its label, which tallied.json publishes, and a
 * repo by owner/name or by its place, never by its ID. A group keeps its place across a rename.
 */
function groupChanges(before: Shown["groups"], after: Shown["groups"]): Change[] {
  if (before === undefined || after === undefined || (before.implicit && after.implicit)) return [];
  const changes: Change[] = [];
  const pairs = pairGroups(before.groups, after.groups);
  after.groups.forEach((group, i) => {
    const item = `group:${group.label}`;
    const was = pairs.before[i];
    if (was === undefined) {
      changes.push({ name: GROUP, from: undefined, to: group.label, setting: "groups", item });
      return;
    }
    if (was.label !== group.label) changes.push({ name: `${GROUP}'s label`, from: was.label, to: group.label, item });
    const name = `${GROUP} ${group.label}`;
    const add = (what: string, from: string | undefined, to: string | undefined) =>
      changes.push({ name: `${name}, ${what}`, from, to, setting: "groups", item });
    for (const source of group.sources) if (!was.sources.includes(source)) add("source", undefined, source);
    for (const source of was.sources) if (!group.sources.includes(source)) add("source", source, undefined);
    group.repos.forEach((repo, at) => {
      if (!was.repos.includes(repo)) add("repo", undefined, repoWords(repo, at));
    });
    was.repos.forEach((repo, at) => {
      if (!group.repos.includes(repo)) add("repo", repoWords(repo, at), undefined);
    });
    if (was.countReposYouDontOwn !== group.countReposYouDontOwn)
      add(NAMES.countReposYouDontOwn, countText(was.countReposYouDontOwn), countText(group.countReposYouDontOwn));
  });
  for (const group of pairs.removed)
    changes.push({ name: GROUP, from: group.label, to: undefined, setting: "groups", item: `group:${group.label}` });
  return changes;
}

const GROUP = "Group";

/** A group's own Count repos you don't own in words: on, off, or following the file's. */
const countText = (on: boolean | undefined) => (on === undefined ? "As the file's" : on ? "Counted" : "Not counted");

/**
 * The card settings' changes, as the Cards section lists them. None carries a mark: they change how published figures
 * are drawn, not what's shown.
 */
function cardChanges(before: Shown["cards"], after: Shown["cards"]): Change[] {
  if (before === undefined || after === undefined) return [];
  const changes: Change[] = [];
  const one = (name: string, from: string, to: string) => {
    if (from !== to) changes.push({ name, from, to });
  };
  one(NAMES.cardLayout, LAYOUT_WORDS[before.layout], LAYOUT_WORDS[after.layout]);
  one(NAMES.cardPreset, presetName(before.preset), presetName(after.preset));
  one(NAMES.cardMode, MODE_WORDS[before.mode], MODE_WORDS[after.mode]);
  one(NAMES.languageColors, COLORS_WORDS[languageColorsOf(before)], COLORS_WORDS[languageColorsOf(after)]);
  one(NAMES.languageMarks, MARKS_WORDS[before.languageMarks], MARKS_WORDS[after.languageMarks]);
  one(NAMES.languageLogos, LOGOS_WORDS[before.languageLogos], LOGOS_WORDS[after.languageLogos]);
  const was = before.languageColorOverrides;
  const is = after.languageColorOverrides;
  for (const [language, color] of Object.entries(is))
    if (was[language] !== color)
      changes.push({ name: `${NAMES.languageColorOverride} ${language}`, from: was[language], to: color });
  for (const [language, color] of Object.entries(was))
    if (is[language] === undefined)
      changes.push({ name: `${NAMES.languageColorOverride} ${language}`, from: color, to: undefined });
  one(NAMES.trophies, trophiesText(before.trophies), trophiesText(after.trophies));
  return changes;
}
