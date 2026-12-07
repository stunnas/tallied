// Lines by language, added up by name and ordered the same way everywhere: most lines changed (added plus removed)
// first, then by name. The data file's rows and the metrics read from them both use this order.

import type { DataFile } from "../schema/data-file.ts";

export interface LanguageLineCount {
  readonly name: string;
  readonly added: number;
  readonly removed: number;
}

/** Most lines changed first, then by name. */
export function byLinesChanged(a: LanguageLineCount, b: LanguageLineCount): number {
  return b.added + b.removed - (a.added + a.removed) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

/**
 * Every language's lines across the lists, under the name `nameOf` gives (the name itself by default), leaving out
 * languages with no lines changed, in byLinesChanged order.
 */
export function sumLanguageLines(
  lists: readonly (readonly LanguageLineCount[] | undefined)[],
  nameOf: (name: string) => string = (name) => name,
): LanguageLineCount[] {
  const totals = new Map<string, { added: number; removed: number }>();
  for (const list of lists) {
    for (const language of list ?? []) {
      const name = nameOf(language.name);
      const total = totals.get(name) ?? { added: 0, removed: 0 };
      totals.set(name, { added: total.added + language.added, removed: total.removed + language.removed });
    }
  }
  return [...totals.entries()]
    .filter(([, t]) => t.added + t.removed > 0)
    .map(([name, t]) => ({ name, added: t.added, removed: t.removed }))
    .sort(byLinesChanged);
}

/**
 * Every language a data file names, in any group's or repo's row: the languages a card drawn from it can show, so the
 * run publishes, and the dashboard's Card studio fetches, the logos of these and no others.
 */
export function dataFileLanguages(file: Pick<DataFile, "days" | "repoDays">): ReadonlySet<string> {
  const names = new Set<string>();
  for (const row of [...file.days, ...file.repoDays])
    for (const language of row.languages ?? []) names.add(language.name);
  return names;
}
