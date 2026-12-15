// What Review and save says in words before the lines: each setting Settings shows that the draft changes, as it was
// and as it will be, by Settings' own names and values (settings-labels.ts). Comments, the file's layout and settings
// Settings doesn't show aren't named: a draft that changes only those has an empty list here, and the review says the
// lines show what changes.
import type { Shown } from "./settings-draft.ts";
import { COAUTHORED_LABELS, hourText, NAMES, UNSET_ZONE } from "./settings-labels.ts";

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
  const setting = <K extends keyof Shown>(
    key: K & keyof typeof NAMES,
    words: (value: NonNullable<Shown[K]>) => string,
  ) => {
    if (before[key] !== after[key])
      changes.push({
        name: NAMES[key],
        from: said(before[key] ?? undefined, words),
        to: said(after[key] ?? undefined, words),
      });
  };
  setting("countReposYouDontOwn", counted);
  setting("coAuthoredLines", (mode) => COAUTHORED_LABELS[mode]);
  if (before.timezone !== after.timezone)
    changes.push({ name: NAMES.timezone, from: before.timezone ?? UNSET_ZONE, to: after.timezone ?? UNSET_ZONE });
  setting("scheduleHour", hourText);
  const was = before.exclude ?? [];
  const is = after.exclude ?? [];
  for (const path of is) if (!was.includes(path)) changes.push({ name: "Excluded path", from: undefined, to: path });
  for (const path of was) if (!is.includes(path)) changes.push({ name: "Excluded path", from: path, to: undefined });
  return changes;
}
