// What Review and save's Changes tab says in words: each setting Settings shows that the draft changes, as it was
// and as it will be, by Settings' own names and values (settings-labels.ts). Settings it doesn't show aren't named: a
// draft that changes only those has an empty list here, and the review says the lines of tallied.yml show what
// changes. Every change
// Settings' own controls make is listed, a new order of the excluded paths included, so that's a guard.
import type { Shown } from "./settings-draft.ts";
import { COAUTHORED_LABELS, excludedPath, hourText, NAMES, SHOW_LEVELS, UNSET_ZONE } from "./settings-labels.ts";
import type { MarkedSetting } from "./settings-marks.ts";

/** One change in words: a setting's name, and its value before and after (`undefined` when added or removed). */
export interface Change {
  readonly name: string;
  readonly from: string | undefined;
  readonly to: string | undefined;
  /** The setting a mark can be on (settings-marks.ts), so Review and save can show its mark beside it. */
  readonly setting?: MarkedSetting;
  /** For an excluded path, the path, as its mark names it. */
  readonly path?: string;
}

/** A value in words, or undefined where the settings don't carry it. */
const said = <T>(value: T | undefined, words: (value: T) => string) => (value === undefined ? undefined : words(value));
const counted = (value: boolean) => (value ? "Counted" : "Not counted");
const published = (value: boolean) => (value ? "Published" : "Not published");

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
      from: published(before.showCount),
      to: published(after.showCount),
      setting: "show-count",
    });
  if (before.anonymousShow !== after.anonymousShow)
    changes.push({
      name: NAMES.anonymousShow,
      from: said(before.anonymousShow, (level) => SHOW_LEVELS[level]),
      to: said(after.anonymousShow, (level) => SHOW_LEVELS[level]),
      setting: "anonymous-show",
    });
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
