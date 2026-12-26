// What Review and save's Changes tab lists, worked out apart from the page so it can be tested: each change in words
// (settings-summary.ts) with the marks it gets (settings-marks.ts), its setting's and, for an excluded path or an
// anonymous row, that path's or row's own, and, where one change moves several private projects (the rows' level), each
// project's own mark beneath it; then each other marked change, which no row shows, by its mark's words; the count
// the tab and the list both say; and the kinds of mark present, whose meanings follow the list.
import { kindsFor, MARK_ORDER, type Mark, type MarkKind } from "./settings-marks.ts";
import type { Change } from "./settings-summary.ts";

/**
 * One row of the Changes tab: a change in words with its marks (and, for the rows' level, each project's own mark,
 * which a single chip would merge), or another marked change by its mark's words.
 */
export type ReviewItem =
  | { readonly change: Change; readonly kinds: readonly MarkKind[]; readonly projects: readonly Mark[] }
  | { readonly alone: string; readonly kinds: readonly MarkKind[] };

export interface ReviewItems {
  readonly items: readonly ReviewItem[];
  /** How many changes: at least 1, as a draft that changes nothing Settings shows still changes the file. */
  readonly count: number;
  /** The kinds of mark among the items, in MARK_ORDER, whose meanings the tab lists after them. */
  readonly kinds: readonly MarkKind[];
}

/**
 * Whether a mark is on a change in words: on its setting and, for an excluded path, an anonymous row, an owner or a
 * named repo, that one's own.
 */
const isOn = (mark: Mark, change: Change) =>
  mark.setting === change.setting &&
  (change.path === undefined || mark.path === change.path) &&
  (change.number === undefined || mark.number === change.number) &&
  (change.item === undefined || mark.item === change.item);

/** The marks a change in words gets. */
function kindsOf(change: Change, marks: readonly Mark[]): MarkKind[] {
  if (change.setting === undefined) return [];
  return kindsFor(
    marks.filter((mark) => isOn(mark, change)),
    [change.setting],
  );
}

export function reviewItems(changes: readonly Change[], marks: readonly Mark[]): ReviewItems {
  const items: ReviewItem[] = [
    ...changes.map((change) => ({
      change,
      kinds: kindsOf(change, marks),
      // The rows' level moves every row that follows it; a row's own level moves that row only, its mark on its line.
      projects:
        change.setting === "anonymous-show" && change.number === undefined
          ? marks.filter((mark) => mark.setting === "anonymous-show")
          : [],
    })),
    // A mark on a change the list already has (its setting and, for a path or an anonymous row, that one) is shown on
    // that change's line; any other, such as a change waiting on a setting no section edits yet, gets a line of its
    // own, by its words.
    ...marks
      .filter((mark) => !changes.some((change) => isOn(mark, change)))
      .map((mark) => ({ alone: mark.text, kinds: [mark.kind] })),
  ];
  return {
    items,
    count: Math.max(items.length, 1),
    kinds: MARK_ORDER.filter((kind) => marks.some((mark) => mark.kind === kind)),
  };
}
