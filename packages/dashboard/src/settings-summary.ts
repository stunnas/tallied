// What Review and save says in words before the lines: each setting Settings shows that the draft changes, as it was
// and as it will be, in the words Settings itself uses ("Publishes from", "Split"). Settings it doesn't show, comments
// and the file's layout aren't named: a draft that changes only those has an empty list here, and the review says the
// lines show what changes.
import type { Shown } from "./settings-draft.ts";
import { hourText } from "./settings-sections.tsx";

/** One change in words: a setting's name, and its value before and after (`undefined` when added or removed). */
export interface Change {
  readonly name: string;
  readonly from: string | undefined;
  readonly to: string | undefined;
}

const COAUTHORED: Readonly<Record<string, string>> = { none: "None", split: "Split", full: "Full" };

const zone = (value: string | undefined) => value ?? "UTC (not set)";
const counted = (value: boolean | undefined) => (value === undefined ? undefined : value ? "Counted" : "Not counted");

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
  if (before.countReposYouDontOwn !== after.countReposYouDontOwn)
    changes.push({
      name: "Count repos you don't own",
      from: counted(before.countReposYouDontOwn),
      to: counted(after.countReposYouDontOwn),
    });
  if (before.coAuthoredLines !== after.coAuthoredLines)
    changes.push({
      name: "Lines in shared commits",
      from: before.coAuthoredLines === undefined ? undefined : COAUTHORED[before.coAuthoredLines],
      to: after.coAuthoredLines === undefined ? undefined : COAUTHORED[after.coAuthoredLines],
    });
  if (before.timezone !== after.timezone)
    changes.push({ name: "Time zone", from: zone(before.timezone), to: zone(after.timezone) });
  if (before.scheduleHour !== after.scheduleHour)
    changes.push({
      name: "Publishes from",
      from: before.scheduleHour === undefined ? undefined : hourText(before.scheduleHour),
      to: after.scheduleHour === undefined ? undefined : hourText(after.scheduleHour),
    });
  const was = before.exclude ?? [];
  const is = after.exclude ?? [];
  for (const path of is) if (!was.includes(path)) changes.push({ name: "Excluded path", from: undefined, to: path });
  for (const path of was) if (!is.includes(path)) changes.push({ name: "Excluded path", from: path, to: undefined });
  return changes;
}
