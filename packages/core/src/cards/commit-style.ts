// What the Commit style card shows, worked out from the data file over the past year (the 365 days ending on the day
// the file was made, as every card counts it): how commits are written.
//
// - commits: non-merge commits in the year.
// - typicalSize: the size range holding the middle commit, in lines changed (commits/commit-style.ts's
//   COMMIT_SIZE_RANGES, both ends counted); undefined with no commits or where lines aren't shown.
// - types: the CARD_TYPES most common Conventional Commit types, largest first, with their shares of the typed commits,
//   and `other`, the share of every other type and of commits with none; empty with no commits.
// - conventionalShare: the share of commits with a Conventional Commit type, from 0 to 1.
// - subjectLength: the subject-length range holding the middle commit, in characters (SUBJECT_LENGTH_RANGES);
//   undefined with no commits.
// - smallShare: commits under SMALL_LINES lines changed, out of all, from 0 to 1; undefined where lines aren't shown or
//   with no commits. smallLines: SMALL_LINES.

import { medianBin } from "../bins.ts";
import type { CommitType } from "../commits/commit-style.ts";
import { commitStyle } from "../metrics/time-and-style.ts";
import type { DataFile } from "../schema/data-file.ts";
import { pastYear } from "./year.ts";

/** How many types the card names before folding the rest into Other: the bar has five colors, one for Other. */
export const CARD_TYPES = 4;
/** A small commit has fewer lines changed than this: the end of the second size bin. */
export const SMALL_LINES = 50;

/** A range of whole numbers, both ends counted; `to` is undefined for the last range, with no end. */
export interface CountRange {
  readonly from: number;
  readonly to: number | undefined;
}

export interface CommitStyleFigures {
  readonly commits: number;
  readonly typicalSize: CountRange | undefined;
  readonly types: readonly { readonly type: Exclude<CommitType, "none">; readonly share: number }[];
  readonly other: number;
  readonly conventionalShare: number;
  readonly subjectLength: CountRange | undefined;
  readonly smallShare: number | undefined;
  readonly smallLines: number;
}

const middle = (bins: readonly { from: number; to: number | undefined; count: number }[]): CountRange | undefined => {
  const at = medianBin(bins.map((bin) => bin.count));
  const bin = at === undefined ? undefined : bins[at];
  return bin === undefined ? undefined : { from: bin.from, to: bin.to };
};

export function commitStyleFigures(file: DataFile): CommitStyleFigures {
  const style = commitStyle(file, pastYear(file));
  const named = style.types.filter((t): t is typeof t & { type: Exclude<CommitType, "none"> } => t.type !== "none");
  const kept = named.slice(0, CARD_TYPES);
  const shown = kept.map(({ type, share }) => ({ type, share }));
  // Other from counts, not 1 minus the shares, so it's exactly 0 when every typed commit is shown.
  const typed = style.types.reduce((sum, t) => sum + t.commits, 0);
  const rest = typed - kept.reduce((sum, t) => sum + t.commits, 0);
  const sized = style.sizes?.reduce((sum, bin) => sum + bin.count, 0) ?? 0;
  const small = style.sizes
    ?.filter((bin) => bin.to !== undefined && bin.to < SMALL_LINES)
    .reduce((s, b) => s + b.count, 0);
  return {
    commits: style.commits,
    typicalSize: style.sizes === undefined ? undefined : middle(style.sizes),
    types: shown,
    other: typed === 0 ? 0 : rest / typed,
    conventionalShare: style.conventionalShare,
    subjectLength: middle(style.subjectLengths),
    smallShare: small === undefined || sized === 0 ? undefined : small / sized,
    smallLines: SMALL_LINES,
  };
}
