// Counting values in bins: each bin is named by its smallest value, in order, and holds everything from that value up to
// the next bin's (the last has no upper end). Commit sizes, subject and session lengths, PR durations and trophies use
// it.

/** The bin `value` falls in, given each bin's smallest value in order; undefined below the first, or for NaN. */
export function binOf(lows: readonly number[], value: number): number | undefined {
  let bin: number | undefined;
  lows.forEach((low, index) => {
    if (value >= low) bin = index;
  });
  return bin;
}

/** Each bin's range of whole numbers, both ends included; the last has no upper end (undefined). */
export function binRanges(
  lows: readonly number[],
): readonly { readonly from: number; readonly to: number | undefined }[] {
  return lows.map((low, index) => {
    const next = lows[index + 1];
    return { from: low, to: next === undefined ? undefined : next - 1 };
  });
}

/** The bin holding the middle count, the lower middle of an even number: the ⌈n/2⌉-th smallest; undefined for none. */
export function medianBin(counts: readonly number[]): number | undefined {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (total === 0) return undefined;
  let seen = 0;
  for (const [bin, n] of counts.entries()) {
    seen += n;
    if (seen >= Math.ceil(total / 2)) return bin;
  }
  return undefined;
}
