// What the Commit style card shows, worked out from the data file over the past year (the 365 days ending on the day
// the file was made, as every card counts it): how commits are written, merges skipped. The data file counts merges as
// commits, each with no type, but sizes and subject lengths only non-merge commits; every non-merge commit has a subject
// length, so their count is the subject-length bins added up, and the merges are the rest, taken out of the untyped.
//
// - commits: non-merge commits in the year.
// - typicalSize: the size range holding the middle commit, in lines changed (commits/commit-style.ts's
//   COMMIT_SIZE_RANGES, both ends counted); undefined with no commits with a size, or where lines aren't shown.
// - types: the CARD_TYPES most common Conventional Commit types, largest first (ties by name), with their shares of the
//   non-merge commits, and `other`, the share of every other type and of commits with none; empty with no commits.
// - conventionalShare: the share of non-merge commits with a Conventional Commit type, from 0 to 1.
// - subjectLength: the subject-length range holding the middle commit, in characters (SUBJECT_LENGTH_RANGES);
//   undefined with no commits.
// - smallShare: commits under SMALL_LINES lines changed, out of the commits with a size, from 0 to 1; undefined with
//   none, or where lines aren't shown. smallLines: SMALL_LINES.

import { medianBin } from "../bins.ts";
import { COMMIT_SIZE_BINS, type CommitType } from "../commits/commit-style.ts";
import { commitStyle } from "../metrics/time-and-style.ts";
import type { DataFile } from "../schema/data-file.ts";
import { pastYear } from "./year.ts";

/** How many types the card names before folding the rest into Other: the bar has five colors, one for Other. */
export const CARD_TYPES = 4;
/** A small commit has fewer lines changed than this: the start of the third size bin, so the share is whole bins. */
export const SMALL_LINES = COMMIT_SIZE_BINS[2];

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

const sum = (counts: readonly { readonly count: number }[]) => counts.reduce((total, bin) => total + bin.count, 0);

export function commitStyleFigures(file: DataFile): CommitStyleFigures {
  const style = commitStyle(file, pastYear(file));
  const commits = sum(style.subjectLengths);
  const merges = Math.max(0, style.commits - commits);
  // style.types is largest first, ties by name, with none last; named types keep that order.
  const named = style.types.filter((t): t is typeof t & { type: Exclude<CommitType, "none"> } => t.type !== "none");
  const share = (n: number) => (commits === 0 ? 0 : n / commits);
  const kept = named.slice(0, CARD_TYPES);
  const conventional = named.reduce((total, t) => total + t.commits, 0);
  const untyped = Math.max(0, (style.types.find((t) => t.type === "none")?.commits ?? 0) - merges);
  const rest = conventional - kept.reduce((total, t) => total + t.commits, 0) + untyped;
  const small = style.sizes?.filter((bin) => bin.to !== undefined && bin.to < SMALL_LINES);
  const sized = style.sizes === undefined ? 0 : sum(style.sizes);
  return {
    commits,
    typicalSize: style.sizes === undefined ? undefined : middle(style.sizes),
    types: kept.map((t) => ({ type: t.type, share: share(t.commits) })),
    other: share(rest),
    conventionalShare: share(conventional),
    subjectLength: middle(style.subjectLengths),
    smallShare: small === undefined || sized === 0 ? undefined : sum(small) / sized,
    smallLines: SMALL_LINES,
  };
}
