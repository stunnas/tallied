// What Review and save says in words before the lines: each setting Settings shows that the draft changes, as it was
// and as it will be, by Settings' own names and values (settings-labels.ts). Settings it doesn't show aren't named: a
// draft that changes only those has an empty list here, and the review says the lines show what changes. Settings'
// own controls change only settings it shows, so that's a guard, not a case they reach today.
import type { Shown } from "./settings-draft.ts";
import { COAUTHORED_LABELS, excludedPath, hourText, NAMES, UNSET_ZONE } from "./settings-labels.ts";

/** One change in words: a setting's name, and its value before and after (`undefined` when added or removed). */
export interface Change {
  readonly name: string;
  readonly from: string | undefined;
  readonly to: string | undefined;
}

/** A value in words, or undefined where the settings don't carry it. */
const said = <T>(value: T | undefined, words: (value: T) => string) => (value === undefined ? undefined : words(value));
const counted = (value: boolean) => (value ? "Counted" : "Not counted");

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
  /** A setting with one value, in words, and undefined on published settings that don't carry it. */
  const setting = <K extends "countReposYouDontOwn" | "coAuthoredLines" | "scheduleHour">(
    key: K,
    words: (value: NonNullable<Shown[K]>) => string,
  ) => {
    if (before[key] !== after[key])
      changes.push({
        name: NAMES[key],
        // `?? undefined` narrows away nothing at run time; it tells the type checker a value here is defined or not.
        from: said(before[key] ?? undefined, words),
        to: said(after[key] ?? undefined, words),
      });
  };
  setting("countReposYouDontOwn", counted);
  setting("coAuthoredLines", (mode) => COAUTHORED_LABELS[mode]);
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
    for (let n = was.get(path) ?? 0; n < count; n++) changes.push({ name: excludedPath(), from: undefined, to: path });
  for (const [path, count] of was)
    for (let n = is.get(path) ?? 0; n < count; n++) changes.push({ name: excludedPath(), from: path, to: undefined });
  return changes;
}
