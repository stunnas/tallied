// What Review and save's Changes tab lists, worked out apart from the page so it can be tested: each change in words
// (settings-summary.ts) with the marks it gets (settings-marks.ts), its setting's and, for an excluded path, that
// path's own, and, where one change moves several private projects (the rows' level), each project's own mark beneath
// it; then each change that waits for approval on a setting no row shows, by its mark's words; the count
// the tab and the list both say; and the kinds of mark present, whose meanings follow the list.
import { kindsFor, MARK_ORDER, type Mark, type MarkKind } from "./settings-marks.ts";
import type { Change } from "./settings-summary.ts";

/**
 * One row of the Changes tab: a change in words with its marks (and, for the rows' level, each project's own mark,
 * which a single chip would merge), or a waiting change by its mark's words.
 */
export type ReviewItem =
  | { readonly change: Change; readonly kinds: readonly MarkKind[]; readonly projects: readonly Mark[] }
  | { readonly waiting: string; readonly kinds: readonly MarkKind[] };

export interface ReviewItems {
  readonly items: readonly ReviewItem[];
  /** How many changes: at least 1, as a draft that changes nothing Settings shows still changes the file. */
  readonly count: number;
  /** The kinds of mark among the items, in MARK_ORDER, whose meanings the tab lists after them. */
  readonly kinds: readonly MarkKind[];
}

/** The marks a change in words gets: its setting's, and for an excluded path, that path's own. */
function kindsOf(change: Change, marks: readonly Mark[]): MarkKind[] {
  if (change.setting === undefined) return [];
  return kindsFor(
    marks.filter((mark) => change.path === undefined || mark.path === change.path),
    [change.setting],
  );
}

export function reviewItems(changes: readonly Change[], marks: readonly Mark[]): ReviewItems {
  const items: ReviewItem[] = [
    ...changes.map((change) => ({
      change,
      kinds: kindsOf(change, marks),
      projects: change.setting === "anonymous-show" ? marks.filter((mark) => mark.setting === "anonymous-show") : [],
    })),
    // A waiting change on a setting the list already has a row for is marked on that row; the rest, on settings no
    // section edits yet, get rows of their own.
    ...marks
      .filter((mark) => mark.kind === "waits" && !changes.some((change) => change.setting === mark.setting))
      .map((mark) => ({ waiting: mark.text, kinds: ["waits"] as const })),
  ];
  return {
    items,
    count: Math.max(items.length, 1),
    kinds: MARK_ORDER.filter((kind) => marks.some((mark) => mark.kind === kind)),
  };
}
