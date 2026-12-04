// Counts that a data-file row leaves out when they're zero, such as PRs closed, review comments, releases and test
// lines: adding two sets of them keeps every count above zero and leaves out the rest.

/** Adds `from`'s counts to `into`'s for each field, leaving out each sum that's zero. */
export function addCounts<K extends string>(
  into: Readonly<Partial<Record<K, number | undefined>>>,
  from: Readonly<Partial<Record<K, number | undefined>>>,
  fields: readonly K[],
): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {};
  for (const field of fields) {
    const sum = (into[field] ?? 0) + (from[field] ?? 0);
    if (sum > 0) out[field] = sum;
  }
  return out;
}
